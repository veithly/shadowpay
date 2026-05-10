# ShadowPay — Confidential Onchain Payroll on Zama FHEVM

[![Sepolia](https://img.shields.io/badge/Sepolia-PayrollVault%20deployed-E8A317?style=flat-square&logo=ethereum&logoColor=white)](https://sepolia.etherscan.io/address/0xbd16E1209Dd9c64EC087192ecE6595092c59BA13)
![FHEVM](https://img.shields.io/badge/Zama%20FHEVM-Solidity%200.8.27-3A2818?style=flat-square)
![Next.js 16](https://img.shields.io/badge/Next.js-16-1A1611?style=flat-square&logo=next.js)
![License](https://img.shields.io/badge/license-BSD--3--Clause--Clear-6E8F2E?style=flat-square)

> **Confidential payroll, finally on-chain.**
> Salary rates, accruals and aggregates live on Ethereum as `euint64`
> ciphertexts. Co-workers, MEV bots, headhunters and competitors see
> nothing but ciphertext. A designated auditor still earns time-locked,
> aggregate-only decrypt access — no admin override, no off-chain SaaS,
> no trusted third party.

ShadowPay is a multi-tenant onchain payroll system built on Zama's
**Fully Homomorphic Encryption Virtual Machine (FHEVM)**. The contract
maintains every salary number under FHE; the frontend wraps the Zama
relayer SDK so each role (employer / employee / auditor) sees only the
ciphertexts it has been granted.

## What's encrypted, what's not

| Field                                         | On-chain visibility |
| --------------------------------------------- | ------------------- |
| Salary rate (per stream)                      | `euint64` — encrypted |
| Accrued balance (per stream)                  | `euint64` — encrypted |
| Per-stream lifetime paid                      | `euint64` — encrypted |
| Per-stream per-period paid                    | `euint64` — encrypted |
| Per-period total paid (per company)           | `euint64` — encrypted |
| Company `committedTotal` aggregate            | `euint64` — encrypted |
| Company `fundedTotal` aggregate               | `euint64` — encrypted |
| Company `paidTotal` aggregate                 | `euint64` — encrypted |
| Vault USDT liquidity (solvency proof)         | `uint256` — public  |
| Per-claim USDT amount at moment of settlement | `uint64` — public   |
| Employee wallet address                       | public              |

Settlement uses real ERC-20 USDT (Zama's Sepolia mock for v1) so the
employee's wallet still sees a normal `transfer` — only the per-claim
number ever leaves encrypted space, identical to ZCash's transparent-
withdraw model. v2 swaps in **cUSDT (ERC-7984)** for fully private
payouts — see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#roadmap).

## Three roles, one ciphertext, three views

| Role     | Decrypts via                                            | Sees                                                | Cannot see                                          |
| -------- | ------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------- |
| Employer | `userDecrypt` (relayer-signed)                          | Their own salary commitments + paid totals          | Other companies' payroll                            |
| Employee | `userDecrypt` (relayer-signed)                          | Their own accrual + claim history                   | Co-worker salaries                                  |
| Auditor  | `unlockForAudit` → `publicDecrypt` (KMS-attested)       | Closed periods past `auditDelay` (aggregates only)  | Live payroll, individual salaries, future periods   |

ACL grants are made on-chain at the moment a handle is created (via
`FHE.allow(handle, addr)`), so every reveal is gated by the contract —
not by client logic.

## Live on Sepolia

| Surface                                           | Address                                                                                                                                       |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `PayrollVault` (multi-tenant confidential vault)  | [`0xbd16E1209Dd9c64EC087192ecE6595092c59BA13`](https://sepolia.etherscan.io/address/0xbd16E1209Dd9c64EC087192ecE6595092c59BA13)                |
| Mock USDT (publicly mintable, Zama's reference)   | [`0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0`](https://sepolia.etherscan.io/address/0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0)                |

Deployment recipe and verification steps are in
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Repository layout

```
ShadowPay/
├── contracts/                       # Hardhat workspace (Solidity ^0.8.27, FHEVM v0.9)
│   ├── contracts/
│   │   ├── PayrollVault.sol         # Core multi-tenant confidential payroll vault (~370 LoC)
│   │   └── MockUSDT.sol             # Sepolia mintable mock for the demo
│   ├── deploy/01_deploy.ts          # Sepolia deploy script
│   ├── tasks/PayrollVault.ts        # Hardhat tasks for ops (mint, fund, decrypt probes…)
│   ├── test/PayrollVault.ts         # FHEVM-mock unit tests
│   └── hardhat.config.ts
└── web/                             # Next.js 16 + Tailwind v4 + RainbowKit / wagmi
    ├── src/app/
    │   ├── page.tsx                 # Landing
    │   ├── employer/                # Employer console (companies, fund, streams, reveal)
    │   ├── employee/                # Employee portal (claim, lifetime reveal)
    │   ├── auditor/                 # Auditor view (period unlock, period reveal)
    │   └── demo/                    # No-wallet, in-memory mock walkthrough
    ├── src/components/              # UI primitives, EncryptedBalance, WalletPill, demo bar
    ├── src/lib/
    │   ├── zama.ts                  # Zama relayer SDK wrapper (userDecrypt + publicDecrypt)
    │   ├── abi/                     # Generated contract ABIs
    │   └── hooks.ts                 # Wagmi-based onchain readers/indexers
    └── scripts/
        ├── setup-demo-wallets.mjs   # Generate + fund 3 env-baked Sepolia roles from one deployer key
        ├── preflight-walkthrough.mjs# Local sanity-check (gas, USDT, active stream, unlockable period)
        └── render-icons.mjs         # Icon pipeline (logo.svg → PWA + favicon set)
```

Architecture deep-dive — data model, ACL grants, KMS flow, indexer
notes, idempotency invariants — lives in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Quick start

### Build and test the contracts

```bash
cd contracts
cp .env.example .env             # set PRIVATE_KEY (deployer) + SEPOLIA_RPC_URL
npm install
npx hardhat compile
npx hardhat test                 # FHEVM-mock unit tests
```

### Deploy to Sepolia

```bash
cd contracts
npx hardhat deploy --network sepolia
npx hardhat verify --network sepolia <PayrollVault address>
```

(Existing deployment addresses above are the canonical Sepolia copies.)

### Run the dApp locally

```bash
cd web
cp .env.local.example .env.local # set NEXT_PUBLIC_SEPOLIA_RPC_URL etc.
npm install
npm run dev                      # http://localhost:3000
```

### Spin up env-baked demo roles (optional)

The frontend ships with a built-in role-swap bar that uses three
EOAs encoded in `.env.local`. Generate + fund them in one command:

```bash
cd web
npm run setup-demo-wallets       # mints USDT + funds 3 roles from your deployer key
npm run dev                      # bottom-right bar lets you swap roles in-page
```

This is purely a developer convenience — production users connect via
RainbowKit / MetaMask / WalletConnect like any other dApp.

## Tech stack

| Layer            | Choice                                                                |
| ---------------- | --------------------------------------------------------------------- |
| Smart contracts  | Solidity `^0.8.27`, FHEVM `v0.9`, Hardhat                             |
| FHE primitives   | `@fhevm/solidity` — `euint64`, `FHE.add`, `FHE.allow`, `FHE.makePubliclyDecryptable` |
| Settlement asset | ERC-20 (`MockUSDT` on Sepolia, swappable for cUSDT/ERC-7984 in v2)    |
| Frontend         | Next.js 16 (Turbopack), Tailwind v4, React 19                         |
| Wallets          | RainbowKit + Wagmi v2 + Viem                                          |
| Relayer SDK      | `@zama-fhe/relayer-sdk` v0.4.x                                        |
| Indexer          | Wagmi `useReadContract` + chunked `getLogs` — no external indexer    |
| Tests            | Hardhat + `@fhevm/hardhat-plugin` (mocked FHE coprocessor)            |

## Documentation

| Doc                                                  | What's inside                                                         |
| ---------------------------------------------------- | --------------------------------------------------------------------- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)       | Contract data model, ACL grants, KMS flow, relayer SDK wrapper, indexer notes, security boundaries |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)           | Sepolia deploy + verification recipe, env-var reference, troubleshooting |

## License

BSD-3-Clause-Clear, matching Zama's FHEVM licensing.
