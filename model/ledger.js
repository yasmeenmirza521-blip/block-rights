// Reference model of contracts/BlockRights.sol (same state, same rules).
// This is a SIMULATION of the contract logic in plain JavaScript, not EVM execution.
const crypto = require("crypto");

const sha256Hex = (buf) => "0x" + crypto.createHash("sha256").update(buf).digest("hex");
const hexToBuf = (h) => Buffer.from(h.replace(/^0x/, ""), "hex");
const ZERO32 = "0x" + "00".repeat(32);

class Revert extends Error {
  constructor(name) { super(name); this.name = name; }
}

// sha256(abi.encodePacked(bytes32 fileHash, bytes32 salt, address owner))
function computeCommitment(fileHash, salt, owner) {
  return sha256Hex(Buffer.concat([hexToBuf(fileHash), hexToBuf(salt), hexToBuf(owner)]));
}

class Ledger {
  constructor(startTime = 1_765_000_000, blockTime = 12) {
    this.time = startTime; this.blockTime = blockTime; this.block = 0;
    this.records = new Map();      // `${owner}:${commitment}` -> {timestamp, revealed}
    this.byOwner = new Map();      // owner -> [commitment]
    this.events = [];
  }
  _mine() { this.block += 1; this.time += this.blockTime; return { block: this.block, timestamp: this.time }; }
  _key(o, c) { return `${o.toLowerCase()}:${c}`; }

  anchor(sender, commitment) {
    if (commitment === ZERO32) throw new Revert("EmptyCommitment");
    const k = this._key(sender, commitment);
    if (this.records.has(k)) throw new Revert("AlreadyAnchored");
    const { block, timestamp } = this._mine();
    this.records.set(k, { timestamp, revealed: false });
    if (!this.byOwner.has(sender)) this.byOwner.set(sender, []);
    this.byOwner.get(sender).push(commitment);
    this.events.push({ name: "Anchored", owner: sender, commitment, timestamp });
    return { block, timestamp };
  }
  getRecord(owner, commitment) {
    const r = this.records.get(this._key(owner, commitment));
    return r ? { exists: true, timestamp: r.timestamp, revealed: r.revealed } : { exists: false, timestamp: 0, revealed: false };
  }
  verifyPossession(owner, fileHash, salt) {            // view / eth_call
    const r = this.records.get(this._key(owner, computeCommitment(fileHash, salt, owner)));
    return { valid: !!r, timestamp: r ? r.timestamp : 0 };
  }
  reveal(sender, fileHash, salt) {
    const c = computeCommitment(fileHash, salt, sender);
    const r = this.records.get(this._key(sender, c));
    if (!r) throw new Revert("RecordNotFound");
    if (r.revealed) throw new Revert("AlreadyRevealed");
    this._mine();
    r.revealed = true;
    this.events.push({ name: "Revealed", owner: sender, commitment: c, fileHash, salt });
  }
}

module.exports = { Ledger, Revert, computeCommitment, sha256Hex, ZERO32 };
