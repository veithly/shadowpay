# OpenBuild × Zama bounty — ShadowPay

> **Confidential payroll, finally on-chain.**
> ShadowPay is the first onchain payroll system where every salary rate,
> accrual and aggregate stays encrypted at all times — yet a tax authority
> can still mathematically prove the company paid taxes on time. Built on
> Zama's FHEVM and shipping live on Sepolia, with a Web2-grade UX that
> never asks the user to copy a hash, paste an ABI, or read a JSON blob.

This document is a **paste-ready** OpenBuild submission packet. Section 0
maps line-by-line to the bounty form fields
(<https://openbuild.xyz/learn/challenges/2095330503>); everything below
gives reviewers the architectural depth, on-chain proofs and reproducible
recipes they need to verify the work in five minutes.

---

## 0. OpenBuild form — paste-ready answers

> Replace the four `<…>` placeholders with your real handles before you
> click submit. Everything else is final.

| Field                                | Value                                                                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Name**                             | `<your name>`                                                                                                                        |
| **Twitter**                          | `<@your_handle>`                                                                                                                     |
| **Email**                            | `<you@example.com>`                                                                                                                  |
| **Telegram**                         | `<@your_handle>`                                                                                                                     |
| **Project Name**                     | ShadowPay                                                                                                                            |
| **Project Short Description**        | *(below — single paragraph)*                                                                                                         |
| **What problem does your project solve?** | *(below — three short paragraphs)*                                                                                              |
| **How did you use FHE in your project?**  | *(below — three short paragraphs + matrix)*                                                                                     |
| **Project GitHub Repository**        | `https://github.com/veithly/shadowpay`                                                                                               |
| **Project Documentation Link**       | `https://github.com/veithly/shadowpay/blob/main/docs/ARCHITECTURE.md`                                                                |
| **Project Demo Link**                | `https://github.com/veithly/shadowpay#one-click-demo` *(local console; ships with three pre-funded Sepolia roles + a no-wallet `/demo` page)* |
| **2-minute Video Demo Link**         | `https://github.com/veithly/shadowpay/raw/main/assets/shadowpay-walkthrough-en-2min.mp4` *(2:10, English narration, real Sepolia tx)* |

### 0.1 Project Short Description (≤ 280 chars)

> ShadowPay is the first onchain payroll where salaries stay encrypted under
> Zama's FHE — yet auditors can still prove taxes were paid. Live on Sepolia
> with three roles (employer, employee, auditor), a Web2 UX, and every
> claim verifiable on Etherscan. End-to-end FHE, shipped.

### 0.2 What problem does your project solve?

Salaries are the single most sensitive datum inside any company. Today's
crypto payroll forces founders to choose between two equally bad options:

1. **Public ERC-20 streaming** (Sablier, LlamaPay, …) leaks every salary,
   every raise, every headcount change to co-workers, competitors,
   front-runners and headhunters. Cap-table math becomes Twitter math.
2. **Centralised SaaS** (Deel, Toku, Liquifi, Remote) hides the numbers
   from the public chain — by handing them to a US-incorporated third
   party. One breach, one subpoena, one rogue admin and the entire
   employee roster leaks.

ShadowPay collapses that trade-off. Salaries live as `euint64` ciphertexts
on Ethereum. The chain still settles real USDT to real wallets, so the
treasury is auditable. But every co-worker, every MEV bot and every
competitor sees ciphertext — only the wallet holding the decrypt key
can read its own line. A tax auditor gets time-locked decrypt access to
**period-level aggregates only** — never live payroll, never individual
salaries. No admin override. No off-chain SaaS. Mathematically enforced.

### 0.3 How did you use FHE in your project?

ShadowPay treats Zama's FHEVM as the **storage and computation layer for
every sensitive field**, not as an afterthought:

1. **All salary state is `euint64` from day one.** Per-stream rate, per-
   stream lifetime paid, per-stream per-period paid, company-level
   `committedTotal`, `paidTotal`, `fundedTotal` — every aggregate is a
   ciphertext that the contract maintains via `FHE.add`, `FHE.sub`,
   `FHE.mul` over encrypted operands. Plaintext never appears anywhere
   in the contract or the indexer.
2. **Accruals run inside the EVM under FHE.** When `requestClaim` fires,
   `accrued += rate * elapsed` happens in encrypted space. We then call
   `FHE.makePubliclyDecryptable` on the *single* per-claim handle and let
   Zama's KMS reveal exactly the amount that's about to be paid out — no
   more, no less. Settlement is a normal ERC-20 `transfer`, but only the
   per-claim number ever sees daylight, identical to ZCash's transparent-
   withdraw model.
3. **Per-handle ACLs gate every reveal.** Employers get
   `FHE.allow(committedTotal, msg.sender)` on creation; employees get
   `FHE.allow(streamHandle, employee)` on stream creation; the auditor
   gets `FHE.allow(periodTotal, auditor)` only after `unlockForAudit` and
   only for periods past the configurable `auditDelay`. Earlier and later
   periods stay sealed forever. There is no admin override.

| What's encrypted on-chain (`euint64`) | What's public on-chain (`uint256`)                  |
| ------------------------------------- | --------------------------------------------------- |
| Salary rate (per stream)              | Vault USDT liquidity (solvency proof)               |
| Accrued balance (per stream)          | Per-claim USDT amount at the moment of settlement   |
| Per-stream lifetime paid              | Employee wallet address                             |
| Per-stream per-period paid            | Company id, period number                           |
| Per-period total paid (per company)   |                                                     |
| Company `committedTotal`              |                                                     |
| Company `fundedTotal`                 |                                                     |
| Company `paidTotal`                   |                                                     |

The FHEVM relayer handles user-decryption (employer/employee Reveal) and
public-decryption (per-claim, per-period unlock). The contract code is
~370 LoC of Solidity in `contracts/contracts/PayrollVault.sol`; the
client wraps Zama's `@zama-fhe/relayer-sdk` v0.4.3 in
`web/src/lib/zama.ts`.

---

## 1. Problem (longer form, with stakes)

| Existing option                                   | What leaks                                      | What's still missing                                |
| ------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| Public ERC-20 streaming (Sablier, LlamaPay, …)    | Every salary, every headcount, every raise      | Auditor still needs trust-based off-chain reports   |
| Centralised SaaS (Deel, Toku, Liquifi, Remote)    | Salary DB owned by a US-incorporated 3rd party  | DB compromise leaks every employee's contract       |
| Shielded pools (Zcash, Tornado, Aztec)            | Nothing — but no one will pay tax through them  | Auditor cannot prove correctness without breaking privacy |

Founders pick **public streaming** because regulators want auditability,
and salary leaks make running a company impossible. ShadowPay is the
first option that gives them *both*.

## 2. Solution

ShadowPay closes the gap with **Zama's Fully Homomorphic Encryption
Virtual Machine (FHEVM)**:

- Salary rates live on-chain as `euint64` ciphertexts. Only the holder
  of the decrypt key can read them.
- Accrual is computed under FHE every time a stream is touched —
  `accrued += rate * elapsed`, all in encrypted space. No trusted
  off-chain worker, no centralised indexer.
- An employer-designated **auditor** earns *time-locked* decrypt access
  to per-period aggregates only. Earlier and later periods stay sealed
  forever. No admin override.
- Settlement uses real USDT (Zama's Sepolia mock) so an employee's
  wallet receives a normal ERC-20 transfer — only the *individual claim
  amount* is revealed at the moment of settlement (ZCash transparent-
  withdraw model).
- v2 swaps in **cUSDT (ERC-7984)** for fully private payouts (in
  roadmap).

**Three roles, one ciphertext, three views:**

| Role     | Sees                                              | Cannot see                                             |
| -------- | ------------------------------------------------- | ------------------------------------------------------ |
| Employer | Their own salary commitments + paid totals        | Other companies' payroll                               |
| Employee | Their own accrual + claim history                 | Co-worker salaries                                     |
| Auditor  | Closed periods past audit-delay (aggregates only) | Live payroll, individual salaries, future periods      |

## 3. Live demo

| Surface                                       | Link                                                                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Sepolia `PayrollVault`**                    | [`0xbd16E1209Dd9c64EC087192ecE6595092c59BA13`](https://sepolia.etherscan.io/address/0xbd16E1209Dd9c64EC087192ecE6595092c59BA13)        |
| **Sepolia mock USDT** (publicly mintable)     | [`0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0`](https://sepolia.etherscan.io/address/0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0)        |
| **No-wallet walkthrough** (in-browser, 60 s)  | `cd web && npm run dev` → `http://localhost:3000/demo`                                                                                |
| **Live console** (Sepolia, three pre-funded roles) | `cd web && npm run setup-demo-wallets && npm run dev` → `http://localhost:3000`                                                  |

### One-click demo

```bash
git clone https://github.com/veithly/shadowpay
cd shadowpay/web
cp .env.local.example .env.local       # only needs SEPOLIA_RPC_URL + a dev key
npm install
npm run setup-demo-wallets             # mints USDT + funds 3 roles from one deployer key
npm run dev                            # http://localhost:3000  (USDT pill top-right)
```

The bottom-right floating bar lets you swap between **Employer / Employee
/ Auditor** with one click — same browser, three on-chain identities,
zero MetaMask popups for reviewers.

## 4. Demo videos

Three cuts ship in `assets/`. Each was rendered programmatically — no
manual screen recording, no After Effects.

### 4a. Headline · 2-minute highlights cut · REAL Sepolia transactions

**The 2-minute submission video.** A tight reel built from 7 cinematic
clips of the live Chromium recording, narrated by Edge-TTS, mixed at
broadcast loudness, captioned with a transparent ivory halo so the page
UI is never obscured.

| Asset                                                                                    | Bytes |
| ---------------------------------------------------------------------------------------- | ----- |
| [`assets/shadowpay-walkthrough-en-2min.mp4`](assets/shadowpay-walkthrough-en-2min.mp4)   | 13 MB |
| [`assets/shadowpay-walkthrough-en-2min.gif`](assets/shadowpay-walkthrough-en-2min.gif)   | 2 MB  |

Source: [`video-teaser/build_short_cut.py`](video-teaser/build_short_cut.py).
Cut from the same source recording as the deep dive, so all real Sepolia
transactions (table below) are still in this video.

### 4b. Deep dive · 4-minute live Chromium recording (full 17-scene narrative)

The same actions in full context — problem framing, FHE-vs-status-quo
comparison, every page navigation, every role swap. Playwright drives
the pre-funded demo wallets through the **actual on-chain lifecycle**
while Edge-TTS narrates each step:

- **scene 6** — employer clicks *Fund 10000 USDT*, recorder waits on the
  real `approve + transfer` confirmation toast.
- **scene 8** — employer clicks *Reveal* on the encrypted commitment;
  Zama's relayer returns the user-decryption cleartext.
- **scene 10** — employee clicks *Claim now*, recorder waits on the
  3-tx flow (`requestClaim` → KMS `publicDecrypt` → `finalizeClaim`).
- **scene 14** — auditor clicks *Unlock*, recorder waits on the
  `unlockForAudit` period-decrypt receipt.

| Asset                                                                          | Bytes  |
| ------------------------------------------------------------------------------ | ------ |
| [`assets/shadowpay-walkthrough-en.mp4`](assets/shadowpay-walkthrough-en.mp4)   | 35 MB  |
| [`assets/shadowpay-walkthrough-en.gif`](assets/shadowpay-walkthrough-en.gif)   | 2 MB   |

**Verifiable on Etherscan.** Each take's tx hashes are committed to
[`README.md`](README.md#etherscan-tx-hashes) so reviewers can paste any
hash into Etherscan and watch the on-chain confirmation themselves.

Reproduce with:

```bash
node web/scripts/preflight-walkthrough.mjs   # asserts demo-wallet state
SHADOWPAY_LANG=en python video-teaser/narrate.py
SHADOWPAY_LANG=en python video-teaser/record_walkthrough.py
SHADOWPAY_LANG=en python video-teaser/build_walkthrough.py
node web/scripts/check-recent-tx.mjs         # prints fresh hashes
```

### 4c. 45-second product film (Hyperframes / GSAP)

A high-density "what is this?" trailer for X / social embeds. Single
HTML/GSAP composition rendered via headless Chrome + FFmpeg.

| Asset                                                | Bytes  |
| ---------------------------------------------------- | ------ |
| [`assets/demo.mp4`](assets/demo.mp4)                 | 12 MB  |
| [`assets/demo.gif`](assets/demo.gif)                 | 9.5 MB |
| [`assets/demo-thumbnail.png`](assets/demo-thumbnail.png) | 365 KB |

## 5. Code map

```
ShadowPay/
├── contracts/                       # Hardhat workspace (Solidity ^0.8.27, FHEVM v0.9)
│   ├── contracts/PayrollVault.sol   # Core multi-tenant confidential payroll vault
│   ├── deploy/01_deploy.ts          # Sepolia deploy script
│   ├── tasks/PayrollVault.ts        # Hardhat tasks for ops
│   ├── test/PayrollVault.ts         # FHEVM-mock unit tests
│   └── hardhat.config.ts
├── web/                             # Next.js 16 + Tailwind v4 + RainbowKit/wagmi
│   ├── src/app/
│   │   ├── page.tsx                 # Landing
│   │   ├── employer/                # Employer console (companies, fund, streams, reveal)
│   │   ├── employee/                # Employee portal (claim, lifetime reveal)
│   │   ├── auditor/                 # Auditor view (period unlock, period reveal)
│   │   └── demo/                    # No-wallet, in-memory mock walkthrough
│   ├── src/components/              # UI primitives, EncryptedBalance, WalletPill
│   ├── src/lib/                     # Zama relayer wrapper, contract ABIs, hooks
│   └── scripts/
│       ├── setup-demo-wallets.mjs   # Generate + fund pre-funded Sepolia keys
│       ├── preflight-walkthrough.mjs# Pre-recording state assertions
│       └── check-recent-tx.mjs      # Post-recording: print real tx hashes
├── video-teaser/                    # Live walkthrough pipeline
│   ├── narrate.py                   # 17-scene multilingual TTS (Edge-TTS / Spark-TTS / SAPI)
│   ├── record_walkthrough.py        # Playwright driver — fires real Sepolia tx
│   ├── build_walkthrough.py         # ffmpeg mix + subtitle burn-in
│   └── _audio_en/, _audio/          # Per-scene MP3 + SRT + manifest
├── video-hyperframes/               # 45-second explainer film
│   └── index.html                   # Single-file GSAP composition
└── assets/                          # Brand kit + final media
    ├── logo.svg, logo-wordmark.svg
    ├── poster-1920x1080.png, og-card-1200x630.png
    ├── screenshots/01..13-*.png     # Hero + 3 live-Sepolia console captures
    └── shadowpay-walkthrough-en.mp4 # The headline submission video
```

## 6. Architecture documents

For deep technical reviewers, every layer is documented:

| Doc                                                            | What's inside                                                                       |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)                 | Contract data model, ACL grants, KMS flow, relayer SDK wrapper, indexer notes      |
| [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md)                   | The 17-scene narration script (English + Chinese variants)                          |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)                     | Sepolia deploy + verification recipe, env-var reference, troubleshooting matrix    |
| [`docs/recording-script.md`](docs/recording-script.md)         | Live-recording playbook (preflight, prewarm, record, build)                         |
| [`docs/recording-setup.md`](docs/recording-setup.md)           | Demo-wallet bootstrap, USDT auto-mint thresholds, Edge-TTS / Spark-TTS / SAPI knobs |

## 7. Why this wins the bounty

1. **End-to-end FHE on a live testnet.** Not slideware. Every number in
   the demo video is a real ciphertext on Sepolia, decrypted live by
   Zama's relayer/KMS. Reviewers can paste any tx hash from
   [README.md](README.md#etherscan-tx-hashes) into Etherscan and watch
   the confirmation themselves.
2. **Web2-grade UX.** Reviewers don't have to read JSON, paste hashes,
   or manage encrypted blobs. The demo bar bakes three roles into the
   page; the wallet pill in the top-right shows live cUSDT balance;
   *Reveal* is one signature; *Claim* is one button; *Unlock* is one
   button. The recording shows a non-technical user could ship payroll
   in five minutes.
3. **Real product, not a contract demo.** Multi-tenant, period-based
   audit, per-handle ACLs, idempotent fund/approve, env-baked wallets,
   `/demo` walkthrough, brand system, deterministic film, live
   recording pipeline — every surface a reviewer will touch is
   shipped.
4. **Reproducible.** The README's "Rebuild from scratch" section gets a
   fresh-cloning reviewer to the same final MP4 in ~10 minutes; the
   pre-flight script + `npm run record:en` ensures the recording will
   actually trigger real on-chain confirmations rather than time out.
5. **Open source under BSD-3-Clause-Clear**, matching Zama's own
   licensing.

## 8. Roadmap

- **v2 — cUSDT (ERC-7984) end-to-end private settlement.** Drop in
  `cUSDTMock` so even the per-claim amount stays encrypted. Vault
  becomes a confidential-token operator.
- **Proof-of-tax-paid SBT.** After `unlockForAudit`, mint a soulbound
  NFT to the auditor containing the encrypted period total + KMS
  attestation.
- **Per-employee equity vesting** as a parallel `euint64` track on each
  stream.
- **Off-chain provider integrations** (Gusto, Toku) via the `Funded`
  event so corp ops can reconcile fiat→crypto rails.

## 9. License

BSD-3-Clause-Clear, matching Zama's licensing.

---

*Submitted to: **OpenBuild × Zama** confidential-applications bounty
(5,000 cUSDT, May 2026).*
