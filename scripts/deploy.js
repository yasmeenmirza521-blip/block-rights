const { ethers } = require("hardhat");

async function main() {
  const BlockRights = await ethers.getContractFactory("BlockRights");
  const c = await BlockRights.deploy();
  await c.waitForDeployment();
  console.log("BlockRights deployed to:", await c.getAddress());
  console.log("Paste this address into the dApp's 'Contract address' field.");
}
main().catch((e) => { console.error(e); process.exit(1); });
