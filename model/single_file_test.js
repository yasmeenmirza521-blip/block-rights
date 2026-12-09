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


// ---- tests ----
// Test cases against the reference model. Prints a table and writes model/results.json

// Synthetic data only (no real or sensitive content).
const ALICE = "0x" + "a1".repeat(20), BOB = "0x" + "b2".repeat(20), MALLORY = "0x" + "c3".repeat(20);
const fileA = Buffer.from("// prototype of novel sorting algorithm v0.1\nfunction fastSort(a){ /* secret idea */ }\n");
const fileA2 = Buffer.from("// prototype of novel sorting algorithm v0.1\nfunction fastSort(a){ /* secret idea! */ }\n"); // 1 char changed
const seededSalt = (n) => "0x" + crypto.createHash("sha256").update("demo-salt-" + n).digest("hex"); // deterministic for the report only
const H = (b) => sha256Hex(b);

const results = []; const log = [];
function test(id, title, input, expected, fn) {
  let actual, pass = false;
  try { const r = fn(); pass = r.ok; actual = r.text; } catch (e) { actual = "UNEXPECTED ERROR " + e.message; }
  results.push({ id, title, input, expected, actual, pass });
}
const expectRevert = (name, fn) => { try { fn(); return { ok: false, text: "no revert" }; } catch (e) { return { ok: e instanceof Revert && e.name === name, text: `revert ${e.name || e.message}` }; } };

let L;
const fresh = () => (L = new Ledger());

test("T1", "Anchor a new commitment", "Alice anchors commitment(fileA, salt1)", "Record exists, timestamp > 0, Anchored event emitted", () => {
  fresh(); const c = computeCommitment(H(fileA), seededSalt(1), ALICE);
  const r = L.anchor(ALICE, c); const g = L.getRecord(ALICE, c);
  log.push({ step: "anchor", fileHash: H(fileA), salt: seededSalt(1), owner: ALICE, commitment: c, block: r.block, timestamp: r.timestamp });
  return { ok: g.exists && g.timestamp === r.timestamp && L.events.at(-1).name === "Anchored", text: `exists=${g.exists}, timestamp=${g.timestamp}, block=${r.block}` };
});
test("T2", "Duplicate anchor by same owner", "Alice anchors the same commitment twice", "Second call reverts AlreadyAnchored (original timestamp kept)", () => {
  fresh(); const c = computeCommitment(H(fileA), seededSalt(1), ALICE); const first = L.anchor(ALICE, c);
  const rv = expectRevert("AlreadyAnchored", () => L.anchor(ALICE, c));
  return { ok: rv.ok && L.getRecord(ALICE, c).timestamp === first.timestamp, text: rv.text + ", timestamp unchanged" };
});
test("T3", "Zero commitment rejected", "Alice anchors 0x00…00", "Reverts EmptyCommitment", () => { fresh(); return expectRevert("EmptyCommitment", () => L.anchor(ALICE, ZERO32)); });
test("T4", "Valid opening proves possession", "Verify(Alice, fileHash, salt1) after anchoring", "valid = true, timestamp = anchoring time", () => {
  fresh(); const c = computeCommitment(H(fileA), seededSalt(1), ALICE); const r = L.anchor(ALICE, c);
  const v = L.verifyPossession(ALICE, H(fileA), seededSalt(1));
  return { ok: v.valid && v.timestamp === r.timestamp, text: `valid=${v.valid}, timestamp=${v.timestamp}` };
});
test("T5", "Wrong salt rejected", "Verify with salt2 instead of salt1", "valid = false", () => {
  fresh(); L.anchor(ALICE, computeCommitment(H(fileA), seededSalt(1), ALICE));
  const v = L.verifyPossession(ALICE, H(fileA), seededSalt(2)); return { ok: !v.valid, text: `valid=${v.valid}` };
});
test("T6", "Modified file rejected", "Verify with fileA2 (one character changed)", "valid = false", () => {
  fresh(); L.anchor(ALICE, computeCommitment(H(fileA), seededSalt(1), ALICE));
  const v = L.verifyPossession(ALICE, H(fileA2), seededSalt(1)); return { ok: !v.valid, text: `valid=${v.valid}` };
});
test("T7", "Wrong claimed owner rejected", "Bob claims Alice's opening", "valid = false", () => {
  fresh(); L.anchor(ALICE, computeCommitment(H(fileA), seededSalt(1), ALICE));
  const v = L.verifyPossession(BOB, H(fileA), seededSalt(1)); return { ok: !v.valid, text: `valid=${v.valid}` };
});
test("T8", "Front-running / copied commitment is useless", "Mallory copies Alice's commitment and anchors it first; Alice anchors afterwards", "Alice's anchor still succeeds; Mallory cannot open it; Alice's opening is valid", () => {
  fresh(); const c = computeCommitment(H(fileA), seededSalt(1), ALICE);
  L.anchor(MALLORY, c); const a = L.anchor(ALICE, c);
  const m = L.verifyPossession(MALLORY, H(fileA), seededSalt(1)); const al = L.verifyPossession(ALICE, H(fileA), seededSalt(1));
  return { ok: !m.valid && al.valid && al.timestamp === a.timestamp, text: `mallory.valid=${m.valid}, alice.valid=${al.valid}` };
});
test("T9", "Earliest valid anchor wins a dispute", "Alice anchors at t1, Bob (who obtained the file later) anchors at t2; both open", "Both openings valid; Alice's timestamp is earlier → Alice has prior possession", () => {
  fresh(); L.anchor(ALICE, computeCommitment(H(fileA), seededSalt(1), ALICE)); L.anchor(BOB, computeCommitment(H(fileA), seededSalt(7), BOB));
  const va = L.verifyPossession(ALICE, H(fileA), seededSalt(1)), vb = L.verifyPossession(BOB, H(fileA), seededSalt(7));
  const winner = va.valid && vb.valid ? (va.timestamp < vb.timestamp ? "Alice" : "Bob") : "none";
  log.push({ step: "dispute", aliceTs: va.timestamp, bobTs: vb.timestamp, winner });
  return { ok: winner === "Alice", text: `Alice ts=${va.timestamp}, Bob ts=${vb.timestamp}, earlier=${winner}` };
});
test("T10", "Confidentiality before reveal", "Inspect all on-chain state/events after anchoring", "Neither the file hash nor the salt appears anywhere", () => {
  fresh(); const fh = H(fileA), salt = seededSalt(1); L.anchor(ALICE, computeCommitment(fh, salt, ALICE));
  const dump = JSON.stringify([...L.records.entries()]) + JSON.stringify(L.events) + JSON.stringify([...L.byOwner.entries()]);
  const leaked = dump.includes(fh.slice(2)) || dump.includes(salt.slice(2)) || dump.includes(fileA.toString("hex"));
  return { ok: !leaked, text: `fileHash/salt/content found in state: ${leaked}` };
});
test("T11", "Owner publicly reveals", "Alice calls reveal(fileHash, salt)", "revealed = true, Revealed event emitted", () => {
  fresh(); const c = computeCommitment(H(fileA), seededSalt(1), ALICE); L.anchor(ALICE, c); L.reveal(ALICE, H(fileA), seededSalt(1));
  return { ok: L.getRecord(ALICE, c).revealed && L.events.at(-1).name === "Revealed", text: `revealed=${L.getRecord(ALICE, c).revealed}` };
});
test("T12", "Second reveal rejected", "Alice reveals twice", "Second call reverts AlreadyRevealed", () => {
  fresh(); L.anchor(ALICE, computeCommitment(H(fileA), seededSalt(1), ALICE)); L.reveal(ALICE, H(fileA), seededSalt(1));
  return expectRevert("AlreadyRevealed", () => L.reveal(ALICE, H(fileA), seededSalt(1)));
});
test("T13", "Reveal without a record rejected", "Bob reveals Alice's opening", "Reverts RecordNotFound", () => {
  fresh(); L.anchor(ALICE, computeCommitment(H(fileA), seededSalt(1), ALICE));
  return expectRevert("RecordNotFound", () => L.reveal(BOB, H(fileA), seededSalt(1)));
});

const passed = results.filter(r => r.pass).length;
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.id.padEnd(4)} ${r.title.padEnd(48)} -> ${r.actual}`);
console.log(`\n${passed}/${results.length} tests passed`);
console.log("\nSample transaction flow (synthetic data):");
const s = log[0];
console.log(`  fileHash   = ${s.fileHash}\n  salt       = ${s.salt}\n  owner      = ${s.owner}\n  commitment = ${s.commitment}  (anchored on-chain)\n  block      = ${s.block}, timestamp = ${s.timestamp}`);
