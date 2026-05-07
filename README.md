<p align="center">
  <img src="assets/poster-1920x1080.png" alt="ShadowPay — Confidential Onchain Payroll on Zama FHEVM" width="100%" />
</p>

<h1 align="center">ShadowPay — Confidential Onchain Payroll on Zama FHEVM</h1>

<p align="center">
  <a href="https://sepolia.etherscan.io/address/0xbd16E1209Dd9c64EC087192ecE6595092c59BA13"><img alt="Sepolia" src="https://img.shields.io/badge/Sepolia-PayrollVault%20deployed-F59E0B?style=flat-square&logo=ethereum&logoColor=white"></a>
  <img alt="FHEVM" src="https://img.shields.io/badge/Zama%20FHEVM-Solidity%200.8.27-8B5CF6?style=flat-square">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-22C55E?style=flat-square">
  <img alt="Bounty" src="https://img.shields.io/badge/OpenBuild%20%C3%97%20Zama-5%2C000%20cUSDT-F59E0B?style=flat-square">
</p>

> **Salaries are the most sensitive data inside any company.**
> ShadowPay is the first onchain payroll where every salary rate, accrual, and aggregate stays
> *encrypted at all times* — yet a tax authority can still prove the company paid taxes on time.
>
> Built for the OpenBuild × Zama bounty (5,000 cUSDT, May 2026).

---

## Why this exists

Today's crypto-payroll stack forces founders to choose between **two bad options**:

| Option                                             | What leaks                                       | What's still missing                            |
| -------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------- |
| Public ERC-20 streaming (Sablier, Llama Pay, …)    | Every salary, headcount, raise, equity grant     | Auditor still needs trust-based off-chain reports |
| Centralised SaaS (Deel, Toku, Liquifi, Remote, …)  | Salary DB owned by a US-incorporated 3rd party   | DB compromise leaks every employee's contract  |

ShadowPay closes that gap with **Zama's Fully Homomorphic Encryption Virtual Machine (FHEVM)**:

- Salary rates live on-chain as `euint64` ciphertexts. Co-workers, competitors, and front-runners see *nothing*.
- Accrual is computed under FHE every time a stream is touched — `accrued += rate * elapsed`, all in encrypted space.
- An employer-designated **auditor** earns time-locked decrypt access to per-period aggregates. Earlier and later periods stay sealed forever.
- Settlement uses real USDT (Zama's Sepolia mock) so an employee's wallet receives a normal ERC-20 transfer — only the *individual claim amount* is revealed at the moment of settlement, identical to ZCash's transparent-withdraw model. v2 swaps in **cUSDT (ERC-7984)** for fully private payouts.

---

## Live demo

| Surface                  | URL                       |
| ------------------------ | ------------------------- |
| Sepolia `PayrollVault`   | [`0xbd16E1209Dd9c64EC087192ecE6595092c59BA13`](https://sepolia.etherscan.io/address/0xbd16E1209Dd9c64EC087192ecE6595092c59BA13) |
| Sepolia mock USDT        | [`0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0`](https://sepolia.etherscan.io/address/0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0) |
| Local dev frontend       | `cd web && npm run dev` → http://localhost:3000 |

---

## Screens

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/01-hero.png" alt="Landing hero — Encrypted salary streams. Auditors still satisfied." />
      <p align="center"><sub><b>Landing hero</b> — gradient headline, sticky glass nav, OpenBuild × Zama bounty pill.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/02-cipher-mockup.png" alt="Ciphertext mockup card showing FHE handles for stream rate, company aggregate, and time-locked auditor view." />
      <p align="center"><sub><b>Cipher mockup</b> — three live FHE handles: per-stream rate, company aggregate, time-locked auditor view.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/03-roles.png" alt="Three-role lifecycle — Employer, Employee, Auditor — each with a distinct ciphertext journey." />
      <p align="center"><sub><b>Three-role lifecycle</b> — Employer, Employee, Auditor; one ciphertext, three perspectives.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/04-features.png" alt="Feature grid: ZK input proofs, real USDT settlement, multi-tenant vault." />
      <p align="center"><sub><b>Why FHEVM</b> — ZK input proofs, real USDT settlement, multi-tenant by design.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/05-final-cta.png" alt="Final CTA: Try the live demo on Sepolia, with deployed contract address." />
      <p align="center"><sub><b>Final CTA</b> — try the live demo with the deployed Sepolia contract address.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/06-employer-connect.png" alt="Employer Console wallet connect prompt." />
      <p align="center"><sub><b>Employer Console</b> — connect prompt → mint USDT → create company → fund → create encrypted streams.</sub></p>
    </td>
  </tr>
</table>

---

## 60-second tour

1. **Open the Employer Console** with two MetaMask wallets ready (Employer + Auditor).
2. Click **Mint 1,000,000 test USDT** in the faucet card — Zama's mock USDT is publicly mintable on Sepolia.
3. **Create a company** with the Auditor wallet's address and a 1-day audit delay. (For demo speed.)
4. **Fund** the vault with 50,000 USDT. Notice the *encrypted* `fundedTotal` aggregate updates next to the *public* liquidity number.
5. **Create an encrypted stream** to a third "Employee" wallet at, say, 60,000 USDT/year. The salary rate is encrypted **in your browser** via the Zama relayer SDK before it ever leaves your machine.
6. Switch to the **Employee Portal** with the employee wallet. Watch the encrypted accrued balance grow. Click **Decrypt** to view your own balance with one EIP-712 signature.
7. After a minute or two, click **Claim**. Three things happen:
   - On-chain `requestClaim` accrues + makes the new balance publicly decryptable.
   - The Zama relayer returns a KMS-signed cleartext.
   - On-chain `finalizeClaim` verifies the signature, transfers USDT, and updates encrypted bookkeeping.
8. Switch to the **Auditor View** with the auditor wallet. Once the audit window has elapsed, hit **Unlock** on a closed period and **Decrypt** the period's encrypted total — without ever seeing live payroll.

---

## Repository layout

```
ShadowPay/
├── contracts/             # Hardhat workspace (Solidity ^0.8.27, FHEVM v0.9)
│   ├── contracts/
│   │   ├── PayrollVault.sol     # Core multi-tenant confidential payroll vault
│   │   └── MockUSDT.sol         # Local-only mintable USDT (Sepolia uses Zama's)
│   ├── deploy/01_deploy.ts
│   ├── tasks/PayrollVault.ts
│   ├── test/PayrollVault.ts
│   └── hardhat.config.ts
└── web/                   # Next.js 16 + Tailwind v4 + RainbowKit/wagmi
    ├── src/app/           # App Router routes
    │   ├── page.tsx           # Landing
    │   ├── employer/          # Employer console
    │   ├── employee/          # Employee portal
    │   └── auditor/           # Auditor view
    ├── src/components/    # UI primitives + EncryptedBalance + Site chrome
    └── src/lib/           # Zama relayer wrapper, contracts ABIs, hooks
```

---

## Quick start

### 1. Backend (Hardhat)

```bash
cd contracts
npm install
cp .env.example .env       # paste your Sepolia private key
npm run compile            # or: npx hardhat compile
npm test                   # run FHEVM-mock unit tests
npx hardhat deploy --network sepolia    # already done, address above
```

### 2. Frontend (Next.js)

```bash
cd web
npm install
cp .env.example .env.local # WalletConnect project id is optional
npm run dev                # http://localhost:3000
```

> The Zama relayer SDK is browser-only (uses WASM + IndexedDB). The frontend
> lazy-loads it the first time a route needs encryption or decryption.

### 3. End-to-end on Sepolia

The `PayrollVault` is already deployed at the address above. Anyone with a Sepolia wallet + 0.05 ETH can run the full flow without redeploying. See `docs/DEMO_SCRIPT.md` for the recording steps.

---

## What's encrypted, what's not

| Field                                   | Public on-chain       | Encrypted (FHE)              |
| --------------------------------------- | --------------------- | ---------------------------- |
| Salary rate (per stream)                |                       | ✅ `euint64`                 |
| Accrued balance (per stream)            |                       | ✅ `euint64`                 |
| Per-stream lifetime paid                |                       | ✅ `euint64`                 |
| Per-period total paid (per company)     |                       | ✅ `euint64`                 |
| Per-stream per-period paid              |                       | ✅ `euint64`                 |
| Company `fundedTotal` aggregate         |                       | ✅ `euint64`                 |
| Company `committedTotal` aggregate      |                       | ✅ `euint64`                 |
| Company `paidTotal` aggregate           |                       | ✅ `euint64`                 |
| Vault USDT liquidity (solvency proof)   | ✅ uint256            |                              |
| Per-claim USDT amount at the moment of settlement | ✅ uint64    |                              |
| Employee wallet address                 | ✅                    |                              |

The only intentional plaintext leak is the **per-claim USDT amount** at the *exact moment* of settlement, which is required for the public ERC-20 transfer. Everything else — salary, accrual, history, equity philosophy, headcount payroll size — is sealed forever.

---

## Compliance story

The contract enforces a per-tenant audit policy at construction time:

- `auditor`: a wallet (e.g. tax authority) that gains future decrypt rights.
- `auditDelay`: how many seconds after a period closes before the auditor can decrypt it.
- `periodLength`: the audit reporting period (e.g. 90 days).

When `block.timestamp >= periodEnd + auditDelay`, the auditor — and *only* the auditor — calls `unlockForAudit(companyId, periodId, streamIds[])`. The contract grants ACL on:

1. The encrypted **company-wide** total paid in that period.
2. The encrypted **per-stream** total paid in that period for any stream the auditor enumerates (used for individual W-2/1099-style statements).

Earlier *and* later periods remain sealed. There is no admin override.

---

## Tech stack

- **Solidity ^0.8.27** with `@fhevm/solidity` v0.9 (`FHE`, `euint64`, `externalEuint64`).
- **Hardhat** + `@fhevm/hardhat-plugin` for in-process FHEVM mock testing.
- **Next.js 16** App Router + Server Components + Turbopack.
- **Tailwind CSS 4** with a hand-rolled OLED dark glassmorphism design system.
- **wagmi 2 / viem 2** for blockchain reads/writes.
- **@rainbow-me/rainbowkit 2** for wallet UX.
- **@zama-fhe/relayer-sdk 0.4** for browser-side encryption + user/public decrypt round-trips.

---

## Roadmap

- **v2 — cUSDT (ERC-7984) end-to-end private settlement.** Replace plain USDT with `cUSDTMock` so even the per-claim amount stays encrypted; the vault becomes a confidential token operator.
- **Quarterly proof-of-tax-paid SBT.** After `unlockForAudit`, the contract mints a soulbound NFT to the auditor that contains the encrypted period total + signed attestation.
- **Per-employee equity vesting** as a parallel `euint64` track on each stream.
- **Off-chain payroll provider integrations** (Gusto, Toku) via the `Funded` event so corp ops can reconcile fiat→crypto rails.

---

## License

BSD-3-Clause-Clear, matching Zama's licensing.
