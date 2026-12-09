# Block Rights: Phase 2 prototype

Zero-knowledge-style IP & prior-art proof system (commit-reveal over SHA-256) for the Ethereum Sepolia testnet.

## What is in here
| Path | What it is | Status |
|---|---|---|
| contracts/BlockRights.sol | Solidity contract (anchor, verifyPossession, reveal) | Written. Compile + test with Hardhat (below) |
| test/BlockRights.test.js | Hardhat tests (same cases as the model) | Written. Run `npx hardhat test` |
| model/ | JavaScript reference model of the contract + 13 test cases | Executed: 13/13 pass (`node model/run_tests.js`) |
| frontend/ | React dApp: local SHA-256, anchor, verify, reveal. Demo mode (simulated ledger) and Sepolia mode (MetaMask) | Demo mode tested end to end in a browser. Sepolia mode wired but needs a deployed contract |
| frontend/block-rights-dapp.html | Prebuilt single-file dApp, just double-click it | Built |

## Run the demo (no install, no wallet)
Open `frontend/block-rights-dapp.html` in a browser. Pick Alice / Bob / Mallory and a synthetic file.

## Compile, test, deploy to Sepolia
```
npm install
npx hardhat test                       # runs test/BlockRights.test.js on a local Hardhat chain
cp .env.example .env                   # fill SEPOLIA_RPC_URL and DEPLOYER_PRIVATE_KEY (throw-away test wallet only)
npm run deploy:sepolia                 # prints the contract address
```
Then open the dApp, choose "Sepolia testnet", paste the address, connect MetaMask.

## Rebuild the frontend
`sh frontend/build.sh` (needs esbuild + react + react-dom available to Node).
