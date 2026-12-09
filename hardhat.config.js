require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

// .env (never commit):  SEPOLIA_RPC_URL=...   DEPLOYER_PRIVATE_KEY=...  (a throw-away test wallet)
module.exports = {
  solidity: "0.8.24",
  networks: {
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "",
      accounts: process.env.DEPLOYER_PRIVATE_KEY ? [process.env.DEPLOYER_PRIVATE_KEY] : [],
    },
  },
};
