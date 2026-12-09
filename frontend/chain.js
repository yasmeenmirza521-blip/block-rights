// Chain adapters. Both expose the same interface so the UI is identical in either mode.
//   accounts / connect() / anchor(c) / verify(owner,fileHash,salt) / getRecord(owner,c) / reveal(fileHash,salt)

const hex = (u8) => "0x" + [...u8].map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (h) => Uint8Array.from(h.replace(/^0x/, "").match(/.{2}/g) || [], (x) => parseInt(x, 16));

export async function sha256(bytes) { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))); }
export const randomSalt = () => hex(crypto.getRandomValues(new Uint8Array(32)));

// commitment = sha256(fileHash || salt || owner)  -- identical to BlockRights.computeCommitment
export async function computeCommitment(fileHash, salt, owner) {
  const b = new Uint8Array(84); b.set(unhex(fileHash), 0); b.set(unhex(salt), 32); b.set(unhex(owner), 64);
  return sha256(b);
}

/* ---------- Demo mode: in-browser simulated ledger (same rules as the contract) ---------- */
export const DEMO_ACCOUNTS = {
  Alice: "0x" + "a1".repeat(20), Bob: "0x" + "b2".repeat(20), Mallory: "0xc3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3",
};
export class DemoChain {
  constructor(store) { this.store = store; this.mode = "demo"; this.s = JSON.parse(store.getItem("br-demo") || '{"block":0,"records":{}}'); }
  _save() { this.store.setItem("br-demo", JSON.stringify(this.s)); }
  reset() { this.s = { block: 0, records: {} }; this._save(); }
  async anchor(from, c) {
    if (/^0x0+$/.test(c)) throw new Error("EmptyCommitment");
    const k = from + ":" + c;
    if (this.s.records[k]) throw new Error("AlreadyAnchored");
    this.s.block += 1; const timestamp = Math.floor(Date.now() / 1000);
    this.s.records[k] = { timestamp, revealed: false, block: this.s.block };
    this._save();
    return { txHash: await sha256(new TextEncoder().encode(k + timestamp)), block: this.s.block, timestamp };
  }
  async getRecord(owner, c) { const r = this.s.records[owner + ":" + c]; return r ? { exists: true, ...r } : { exists: false, timestamp: 0, revealed: false }; }
  async verify(owner, fileHash, salt) { const r = this.s.records[owner + ":" + (await computeCommitment(fileHash, salt, owner))]; return { valid: !!r, timestamp: r ? r.timestamp : 0 }; }
  async reveal(from, fileHash, salt) {
    const k = from + ":" + (await computeCommitment(fileHash, salt, from)); const r = this.s.records[k];
    if (!r) throw new Error("RecordNotFound"); if (r.revealed) throw new Error("AlreadyRevealed");
    r.revealed = true; this._save(); return { txHash: await sha256(new TextEncoder().encode("reveal" + k)) };
  }
}

/* ---------- Sepolia mode: MetaMask (window.ethereum) + hand-encoded ABI calls ---------- */
// 4-byte selectors = keccak256(signature)[0:4]
const SEL = { anchor: "eecdf927", verify: "c07edc0c", reveal: "fc334e8c", getRecord: "3aef11b1" };
const w32 = (h) => h.replace(/^0x/, "").padStart(64, "0");
export const SEPOLIA_CHAIN_ID = "0xaa36a7";

export class EthChain {
  constructor(address) { this.address = address; this.mode = "sepolia"; }
  async connect() {
    if (!window.ethereum) throw new Error("No wallet found. Install MetaMask.");
    try { await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: SEPOLIA_CHAIN_ID }] }); } catch (e) { throw new Error("Please switch your wallet to the Sepolia test network."); }
    const [a] = await window.ethereum.request({ method: "eth_requestAccounts" }); return a;
  }
  _call(data) { return window.ethereum.request({ method: "eth_call", params: [{ to: this.address, data }, "latest"] }); }
  async _send(from, data) {
    const txHash = await window.ethereum.request({ method: "eth_sendTransaction", params: [{ from, to: this.address, data }] });
    for (let i = 0; i < 90; i++) {
      const r = await window.ethereum.request({ method: "eth_getTransactionReceipt", params: [txHash] });
      if (r) {
        if (r.status !== "0x1") throw new Error("Transaction reverted (already anchored / not found).");
        const blk = await window.ethereum.request({ method: "eth_getBlockByNumber", params: [r.blockNumber, false] });
        return { txHash, block: parseInt(r.blockNumber, 16), timestamp: parseInt(blk.timestamp, 16) };
      }
      await new Promise((ok) => setTimeout(ok, 2000));
    }
    throw new Error("Timed out waiting for confirmation.");
  }
  anchor(from, c) { return this._send(from, "0x" + SEL.anchor + w32(c)); }
  reveal(from, fileHash, salt) { return this._send(from, "0x" + SEL.reveal + w32(fileHash) + w32(salt)); }
  async verify(owner, fileHash, salt) {
    const r = (await this._call("0x" + SEL.verify + w32(owner) + w32(fileHash) + w32(salt))).slice(2);
    return { valid: BigInt("0x" + r.slice(0, 64)) === 1n, timestamp: Number(BigInt("0x" + r.slice(64, 128))) };
  }
  async getRecord(owner, c) {
    const r = (await this._call("0x" + SEL.getRecord + w32(owner) + w32(c))).slice(2);
    return { exists: BigInt("0x" + r.slice(0, 64)) === 1n, timestamp: Number(BigInt("0x" + r.slice(64, 128))), revealed: BigInt("0x" + r.slice(128, 192)) === 1n };
  }
}
