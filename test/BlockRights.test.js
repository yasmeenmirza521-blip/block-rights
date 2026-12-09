// Hardhat (ethers v6) tests mirroring the 13 cases in model/run_tests.js.
// Run with:  npx hardhat test
const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("BlockRights", () => {
  let c, alice, bob, mallory;
  const fileHash = ethers.sha256(ethers.toUtf8Bytes("secret idea v0.1"));
  const fileHash2 = ethers.sha256(ethers.toUtf8Bytes("secret idea v0.1!"));
  const salt1 = ethers.sha256(ethers.toUtf8Bytes("salt-1"));
  const salt2 = ethers.sha256(ethers.toUtf8Bytes("salt-2"));
  const commit = (fh, s, owner) => ethers.sha256(ethers.concat([fh, s, owner]));

  beforeEach(async () => {
    [alice, bob, mallory] = await ethers.getSigners();
    c = await (await ethers.getContractFactory("BlockRights")).deploy();
    await c.waitForDeployment();
  });

  it("T0 on-chain computeCommitment matches client-side computation", async () => {
    expect(await c.computeCommitment(fileHash, salt1, alice.address)).to.equal(commit(fileHash, salt1, alice.address));
  });

  it("T1 anchors a commitment and emits Anchored", async () => {
    const cm = commit(fileHash, salt1, alice.address);
    await expect(c.connect(alice).anchor(cm)).to.emit(c, "Anchored");
    const [exists, ts, revealed] = await c.getRecord(alice.address, cm);
    expect(exists).to.equal(true); expect(ts).to.be.greaterThan(0n); expect(revealed).to.equal(false);
  });

  it("T2 rejects duplicate anchor by the same owner", async () => {
    const cm = commit(fileHash, salt1, alice.address);
    await c.connect(alice).anchor(cm);
    await expect(c.connect(alice).anchor(cm)).to.be.revertedWithCustomError(c, "AlreadyAnchored");
  });

  it("T3 rejects the zero commitment", async () => {
    await expect(c.anchor(ethers.ZeroHash)).to.be.revertedWithCustomError(c, "EmptyCommitment");
  });

  it("T4 valid opening proves possession with the anchoring timestamp", async () => {
    const cm = commit(fileHash, salt1, alice.address);
    await c.connect(alice).anchor(cm);
    const [, ts] = await c.getRecord(alice.address, cm);
    const [valid, vts] = await c.verifyPossession(alice.address, fileHash, salt1);
    expect(valid).to.equal(true); expect(vts).to.equal(ts);
  });

  it("T5-T7 wrong salt, modified file or wrong owner are rejected", async () => {
    await c.connect(alice).anchor(commit(fileHash, salt1, alice.address));
    expect((await c.verifyPossession(alice.address, fileHash, salt2))[0]).to.equal(false);
    expect((await c.verifyPossession(alice.address, fileHash2, salt1))[0]).to.equal(false);
    expect((await c.verifyPossession(bob.address, fileHash, salt1))[0]).to.equal(false);
  });

  it("T8 copied commitment (front-running) is useless to the attacker", async () => {
    const cm = commit(fileHash, salt1, alice.address);
    await c.connect(mallory).anchor(cm);            // attacker copies and anchors first
    await c.connect(alice).anchor(cm);              // victim is not blocked
    expect((await c.verifyPossession(mallory.address, fileHash, salt1))[0]).to.equal(false);
    expect((await c.verifyPossession(alice.address, fileHash, salt1))[0]).to.equal(true);
  });

  it("T9 the earlier valid anchor wins a dispute", async () => {
    await c.connect(alice).anchor(commit(fileHash, salt1, alice.address));
    await c.connect(bob).anchor(commit(fileHash, salt2, bob.address));
    const [, ta] = await c.verifyPossession(alice.address, fileHash, salt1);
    const [, tb] = await c.verifyPossession(bob.address, fileHash, salt2);
    expect(ta).to.be.lessThan(tb);
  });

  it("T11-T13 reveal works once, only for an existing record", async () => {
    const cm = commit(fileHash, salt1, alice.address);
    await c.connect(alice).anchor(cm);
    await expect(c.connect(bob).reveal(fileHash, salt1)).to.be.revertedWithCustomError(c, "RecordNotFound");
    await expect(c.connect(alice).reveal(fileHash, salt1)).to.emit(c, "Revealed");
    expect((await c.getRecord(alice.address, cm))[2]).to.equal(true);
    await expect(c.connect(alice).reveal(fileHash, salt1)).to.be.revertedWithCustomError(c, "AlreadyRevealed");
  });
});
