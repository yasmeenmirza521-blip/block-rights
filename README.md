# Block Rights

**Zero-Disclosure Intellectual Property and Prior-Art Proof System**

Term project, *Blockchain Technology and Applications*, School of Artificial Intelligence (Department of AI/DS), University of Management and Technology.
Phase 2: Project Development. Domain: Intellectual Property and Content Ownership.

GitHub repository: https://github.com/yasmeenmirza521-blip/block-rights
Full report: [`docs/Block_Rights_Phase2_Report.docx`](docs/Block_Rights_Phase2_Report.docx)

## Objective
Let a creator prove that they held a confidential file (source code, trade secret, draft invention) at a given time **without publishing it**. The browser hashes the file locally, combines the hash with a random salt, and anchors only the resulting commitment in an Ethereum smart contract. The contract stores the immutable block timestamp. In a dispute the creator privately opens the commitment to an arbiter, who checks it against the chain.

> **Important:** the implemented scheme is a salted hash commitment that is later opened with the file hash and salt (preimage verification). It is **not** a zero-knowledge proof (zk-SNARK); that is listed as future work. The Demo ledger and the JavaScript model are simulations, not the Ethereum blockchain.

## Implementation status (matches the report, section 1)
| Item | Status |
|---|---|
| Solidity contract `contracts/BlockRights.sol` (anchor, verifyPossession, reveal, getRecord) | Implemented (source written). Not yet compiled or deployed by the team |
| JavaScript reference model of the contract rules (`model/`) | Implemented and executed: 13 of 13 test cases pass |
| Hardhat test suite `test/BlockRights.test.js` | Written, not yet executed. Mirrors the 13 model cases |
| React dApp, Demo mode (simulated ledger) | Implemented and tested in a browser |
| React dApp, Sepolia mode (MetaMask) | Code written, not run against a live contract |
| Deployment to Sepolia | Not done. No contract address or transaction hash is claimed |
| zk-SNARK proof, encrypted backup, batch anchoring, Layer 2 | Proposed only |

## Features
- Local SHA-256 hashing (Web Crypto API); the file is never uploaded
- Salted commitment: `commitment = sha256(fileHash || salt || owner)`
- Anchor, verify possession, optional public reveal
- Front-running resistance: records are keyed by (owner, commitment) and the owner address is inside the commitment
- Downloadable ownership certificate (JSON)
- Demo mode with three accounts (Alice, Bob, Mallory) and Sepolia mode through MetaMask
- 13 test cases on the reference model; matching Hardhat tests for the real contract

## Technologies
Solidity 0.8.x, Hardhat, ethers v6, React 19 (bundled with esbuild into one HTML file), Web Crypto API, Node.js 18+, MetaMask, Ethereum Sepolia test network.

## Repository structure
| Path | Purpose |
|---|---|
| `contracts/BlockRights.sol` | Smart contract |
| `test/BlockRights.test.js` | Hardhat tests for the contract |
| `scripts/deploy.js` | Sepolia deployment script (not yet run) |
| `hardhat.config.js`, `package.json`, `.env.example` | Hardhat setup, dependencies, environment template |
| `model/ledger.js`, `model/run_tests.js` | JavaScript reference model and 13-case runner |
| `model/single_file_test.js` | Same tests in one file for online Node.js compilers |
| `frontend/` | React dApp source (`app.jsx`, `chain.js`, `style.css`, `build.sh`) and prebuilt `block-rights-dapp.html` |
| `screenshots/` | Screenshots of the working dApp (Demo mode) |
| `docs/` | Phase 2 project report |

## Dependencies and installation
Requirements: **Node.js 18 or newer** (https://nodejs.org) and npm. Sepolia mode additionally needs MetaMask, a free RPC URL (Alchemy or Infura) and test ETH from a Sepolia faucet. Use a throw-away test wallet only; never commit a private key.

```
npm install
```
This installs `hardhat`, `@nomicfoundation/hardhat-toolbox` and `dotenv`.

## How to run
**1. Demo (no install, no wallet):** open `frontend/block-rights-dapp.html` in a browser, choose "Demo ledger", pick Alice, Bob or Mallory and a synthetic file.

**2. Reference model tests (Node.js only):**
```
node model/run_tests.js
```
Expected: `13/13 tests passed`. (Online compiler: paste `model/single_file_test.js`.)

**3. Contract tests (local Hardhat chain):**
```
npx hardhat test
```
Alternative without installing anything: paste the contract into https://remix.ethereum.org, compile with 0.8.24, deploy to the "Remix VM" and call the functions.

**4. Deploy to Sepolia and use Sepolia mode:**
```
cp .env.example .env        # fill SEPOLIA_RPC_URL and DEPLOYER_PRIVATE_KEY (test wallet only)
npm run deploy:sepolia      # prints the contract address
```
Open the dApp, choose "Sepolia testnet", paste the address and connect MetaMask.

**5. Rebuild the dApp (optional):** `sh frontend/build.sh` (needs esbuild, react and react-dom available to Node).

## Screenshots (Demo mode, simulated ledger, synthetic data)
These are the report's Figures 4 to 7. They are not Sepolia transactions.

| Figure 4: anchor a file as Alice | Figure 5: verify original file (valid) |
|---|---|
| ![Figure 4](screenshots/figure4_anchor.png) | ![Figure 5](screenshots/figure5_verify_valid.png) |
| **Figure 6: modified file rejected** | **Figure 7: another account rejected** |
| ![Figure 6](screenshots/figure6_modified_rejected.png) | ![Figure 7](screenshots/figure7_other_account_rejected.png) |

## Limitations
Proves possession of an exact file at a time, not authorship. Losing the salt or file means the proof is lost. Changing one byte changes the hash. The dApp reads the whole file into memory. Sepolia is a test network. Gas costs are not yet measured. Use synthetic data only.

## Team
Yasmeen Mirza (S2024332001), Eman Mustafa (S2024332037)

## AI-tool disclosure
Claude (Anthropic) was used to help draft the contract, the reference model, the dApp and the report. The team is responsible for checking the accuracy of the content.
