# Deployment

This file documents how to deploy ShadowPay from scratch and reproduce the
live Sepolia demo at
[`0xbd16E1209Dd9c64EC087192ecE6595092c59BA13`](https://sepolia.etherscan.io/address/0xbd16E1209Dd9c64EC087192ecE6595092c59BA13).

## Prerequisites

- Node.js ≥ 20
- `npm` ≥ 10
- A Sepolia-funded wallet (≈ 0.05 ETH covers everything below)
- (Optional) An Infura / Alchemy / public-node RPC endpoint

## 1. Configure `contracts/.env`

```dotenv
# Required: hex private key (with 0x prefix) of the wallet that will deploy.
PRIVATE_KEY=0xyour_private_key_here

# Optional: explicit Sepolia RPC. Falls back to https://ethereum-sepolia-rpc.publicnode.com
SEPOLIA_RPC_URL=

# Optional: only used when MNEMONIC is set instead of PRIVATE_KEY.
INFURA_API_KEY=
MNEMONIC=
```

`hardhat.config.ts` prefers `PRIVATE_KEY` if present; otherwise falls back to a
12-word `MNEMONIC` so existing FHEVM-template users keep working.

## 2. Compile + test

```bash
cd contracts
npm install
npx hardhat compile        # produces artifacts + typings
npm test                   # runs PayrollVault.ts unit tests against the FHEVM mock
```

Expected output: 5 passing specs (creation, funding, encrypted-rate streams,
accrual + lifetime paid, auditor unlock).

## 3. Deploy to Sepolia

```bash
npx hardhat deploy --network sepolia --tags PayrollVault
```

The deploy script (`deploy/01_deploy.ts`) will:

1. Detect the active network.
2. On any local network, deploy `MockUSDT` first.
3. On Sepolia, **reuse** the existing public Zama mock USDT at
   `0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0` — no new ERC-20 needed.
4. Deploy `PayrollVault(usdt)` and write `deployments/sepolia/PayrollVault.json`.

Output ends with the deployed address and a 6-digit gas summary. Save the
address — you'll paste it into `web/src/lib/contracts.ts` next.

## 4. Wire up the frontend

```bash
cd ../web
npm install
cp .env.example .env.local
```

If you re-deployed and got a new vault address, update
`web/src/lib/contracts.ts`:

```ts
export const ADDRESSES = {
  sepolia: {
    PayrollVault: "0xYOUR_NEW_ADDRESS" as const,
    MockUSDT:     "0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0" as const,
    cUSDTMock:    "0x4E7B06D78965594eB5EF5414c357ca21E1554491" as const,
  },
} as const;
```

Then re-extract ABIs (only needed if you changed the contract):

```bash
node -e "
  const fs = require('fs');
  const v = require('../contracts/artifacts/contracts/PayrollVault.sol/PayrollVault.json');
  const u = require('../contracts/artifacts/contracts/MockUSDT.sol/MockUSDT.json');
  fs.writeFileSync('src/lib/abi/PayrollVault.json', JSON.stringify(v.abi, null, 2));
  fs.writeFileSync('src/lib/abi/MockUSDT.json', JSON.stringify(u.abi, null, 2));
"
```

## 5. Run the dev server

```bash
npm run dev
```

Open http://localhost:3000, connect MetaMask on Sepolia, and follow the
60-second tour in the [README](../README.md).

## 6. Production build

```bash
npm run build
npm start
```

The Next config disables server-side bundling of `@zama-fhe/relayer-sdk`
(WASM/IndexedDB) so SSR works correctly.

## Verifying the deployment on Etherscan

```bash
npx hardhat verify --network sepolia 0xbd16E1209Dd9c64EC087192ecE6595092c59BA13 0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0
```

(Substitute your deployment address + the USDT constructor argument.)

## Cost summary (Sepolia, May 7 2026)

| Operation               | Approx gas | Notes                                    |
| ----------------------- | ---------- | ---------------------------------------- |
| Deploy `PayrollVault`   | ~3.0M      | One-time, all subsequent companies share |
| `createCompany`         | ~250k      | Initialises 3 encrypted aggregates       |
| `fund`                  | ~150k      | ERC-20 transferFrom + 1 FHE add          |
| `createStream`          | ~600k      | `FHE.fromExternal` proof verification    |
| `requestClaim`          | ~250k      | accrue + makePubliclyDecryptable         |
| `finalizeClaim`         | ~450k      | checkSignatures + bookkeeping + transfer |
| `unlockForAudit`        | ~200k      | + ~30k per stream id specified           |

FHE operations are 2–10× more expensive than plain Solidity, but everything
fits comfortably under the 30M block gas limit.
