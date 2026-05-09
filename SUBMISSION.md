# OpenBuild × Zama bounty submission — ShadowPay

> **One-liner.** ShadowPay is the first onchain payroll where every salary
> rate, accrual and aggregate stays encrypted at all times — yet a tax
> authority can still prove the company paid taxes on time. Built on
> Zama's FHEVM and shipping live on Sepolia.

This document is a **paste-ready** OpenBuild submission packet. Each section
maps directly to a field in the bounty form
(<https://openbuild.xyz/learn/challenges/2095330503>); all media and code links
point at this same repository.

---

## 1. Problem

Today's crypto-payroll stack forces founders to choose between two bad options:

| Option                                               | What leaks                                       | What's still missing                                |
| ---------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------- |
| Public ERC-20 streaming (Sablier, LlamaPay, …)       | Every salary, headcount, raise, equity grant     | Auditor still needs trust-based off-chain reports   |
| Centralised SaaS (Deel, Toku, Liquifi, Remote, …)    | Salary DB owned by a US-incorporated 3rd party   | DB compromise leaks every employee's contract       |

Salaries are the single most sensitive data inside any company. If the chain
sees them, every co-worker, competitor, headhunter and front-runner sees them.
If a SaaS owns them, every breach leaks them.

## 2. Solution

ShadowPay closes that gap with **Zama's Fully Homomorphic Encryption Virtual
Machine (FHEVM)**:

- Salary rates live on-chain as `euint64` ciphertexts. Only the holder of the
  decrypt key can read them.
- Accrual is computed under FHE every time a stream is touched —
  `accrued += rate * elapsed`, all in encrypted space. No trusted off-chain
  worker.
- An employer-designated **auditor** earns *time-locked* decrypt access to
  per-period aggregates only. Earlier and later periods stay sealed forever.
  No admin override.
- Settlement uses real USDT (Zama's Sepolia mock) so an employee's wallet
  receives a normal ERC-20 transfer — only the *individual claim amount* is
  revealed at the moment of settlement, identical to ZCash's transparent-
  withdraw model.
- v2 swaps in **cUSDT (ERC-7984)** for fully private payouts (in roadmap).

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
| **Live console** (Sepolia, env-baked wallets) | `cd web && npm run setup-demo-wallets && npm run dev` → `http://localhost:3000`                                                       |

## 4. Demo videos

Three cuts ship in `assets/`. Each was rendered programmatically — no manual
screen-recording, no After Effects.

### 4a. Headline · 1:53 highlights cut with REAL Sepolia transactions

**The submission video.** A tight 1-min-53-s reel built from 7 cinematic
clips of the live Chromium recording, re-narrated by Edge-TTS at +12% rate,
mixed at -19 LUFS broadcast loudness, captioned with a transparent ivory
halo so the page UI is never obscured.

| Asset                                                                                    | Bytes |
| ---------------------------------------------------------------------------------------- | ----- |
| [`assets/shadowpay-walkthrough-en-2min.mp4`](assets/shadowpay-walkthrough-en-2min.mp4)   | 9 MB  |
| [`assets/shadowpay-walkthrough-en-2min.gif`](assets/shadowpay-walkthrough-en-2min.gif)   | 1.3 MB|

Source: [`video-teaser/build_short_cut.py`](video-teaser/build_short_cut.py).
The clips are sliced out of the same 4:43 source recording as the deep dive,
so all four real Sepolia transactions (table below) are still in this video.

### 4b. Deep dive · 4:43 live Chromium recording (full 17-scene narrative)

The same actions in full context — problem framing, FHE-vs-status-quo
comparison, every page navigation, every demo-wallet role swap. Playwright
drives the env-baked demo wallets through the **actual on-chain lifecycle**
while Edge-TTS narrates each step:

- **scene 6** — employer clicks *Fund 10000 USDT*, recorder waits on the real
  `approve + transfer` confirmation toast.
- **scene 8** — employer clicks *Reveal* on the encrypted commitment, Zama's
  relayer returns the user-decryption cleartext.
- **scene 10** — employee clicks *Claim now*, recorder waits on the 3-tx
  flow (`requestClaim` → KMS `publicDecrypt` → `finalizeClaim`).
- **scene 14** — auditor clicks *Unlock*, recorder waits on the
  `unlockForAudit` period-decrypt receipt.

| Asset                                                                          | Bytes  |
| ------------------------------------------------------------------------------ | ------ |
| [`assets/shadowpay-walkthrough-en.mp4`](assets/shadowpay-walkthrough-en.mp4)   | 26 MB  |
| [`assets/shadowpay-walkthrough-en.gif`](assets/shadowpay-walkthrough-en.gif)   | 1.5 MB |

**Verifiable on Etherscan.** The 4 L1 transactions captured during the take
(block range `10819816..10819827`):

| Scene                  | Wallet   | Tx hash                                                                                                                              |
| ---------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 6 — Fund vault         | Employer | [`0xd07498…4d25`](https://sepolia.etherscan.io/tx/0xd07498c5f6007ade0b78fa5dcfcb41a2b46c727b86c805e1c0aaf8ed4e324d25)                  |
| 10 — `requestClaim`    | Employee | [`0x4b68c8…c106`](https://sepolia.etherscan.io/tx/0x4b68c856767a494bbf57a91460dcc348ef57476e04083be1970408fbddc2c106)                  |
| 10 — `finalizeClaim`   | Employee | [`0xb99673…a6dd`](https://sepolia.etherscan.io/tx/0xb996735d1e424f737d8d0991884e771c584c825475d0e9c1d7c0fc3b72d0a6dd)                  |
| 14 — `unlockForAudit`  | Auditor  | [`0xb34149…e464`](https://sepolia.etherscan.io/tx/0xb3414954901d147d7437711cbfca153ca93b1c3077b5608f6b79421d92f5e464)                  |

Reproduce with:

```bash
node web/scripts/preflight-walkthrough.mjs   # asserts demo-wallet state
SHADOWPAY_LANG=en python video-teaser/narrate.py
SHADOWPAY_LANG=en python video-teaser/record_walkthrough.py
SHADOWPAY_LANG=en python video-teaser/build_walkthrough.py
node web/scripts/check-recent-tx.mjs         # prints fresh hashes
```

### 4c. 45-second product film (Hyperframes / GSAP)

A high-density "what is this?" trailer for X/social embeds. Single HTML/GSAP
composition rendered via headless Chrome + FFmpeg.

| Asset                                                | Bytes |
| ---------------------------------------------------- | ----- |
| [`assets/demo.mp4`](assets/demo.mp4)                 | 12 MB |
| [`assets/demo.gif`](assets/demo.gif)                 | 9.5 MB|
| [`assets/demo-thumbnail.png`](assets/demo-thumbnail.png) | 365 KB|

### 4d. 3.5-min Chinese narration (screenshot stills + Spark-TTS)

For ZH-language reviewers. Generated via Gitee AI's Spark-TTS-0.5B.

| Asset                                                                          | Bytes  |
| ------------------------------------------------------------------------------ | ------ |
| [`assets/shadowpay-teaser-narrated.mp4`](assets/shadowpay-teaser-narrated.mp4) | 6.5 MB |

## 5. Code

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
│   ├── src/components/              # UI primitives, EncryptedBalance, demo wallet bar
│   ├── src/lib/                     # Zama relayer wrapper, contract ABIs, hooks
│   └── scripts/
│       ├── setup-demo-wallets.mjs   # Generate + fund env-baked Sepolia keys
│       ├── preflight-walkthrough.mjs# Pre-recording state assertions (NEW)
│       └── check-recent-tx.mjs      # Post-recording: print real tx hashes (NEW)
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

## 6. What's encrypted, what's not

| Field                                              | Public on-chain | Encrypted (FHE) |
| -------------------------------------------------- | --------------- | --------------- |
| Salary rate (per stream)                           |                 | ✅ `euint64`    |
| Accrued balance (per stream)                       |                 | ✅ `euint64`    |
| Per-stream lifetime paid                           |                 | ✅ `euint64`    |
| Per-period total paid (per company)                |                 | ✅ `euint64`    |
| Per-stream per-period paid                         |                 | ✅ `euint64`    |
| Company `fundedTotal` aggregate                    |                 | ✅ `euint64`    |
| Company `committedTotal` aggregate                 |                 | ✅ `euint64`    |
| Company `paidTotal` aggregate                      |                 | ✅ `euint64`    |
| Vault USDT liquidity (solvency proof)              | ✅ `uint256`    |                 |
| Per-claim USDT amount at moment of settlement      | ✅ `uint64`     |                 |
| Employee wallet address                            | ✅              |                 |

## 7. Why this wins the bounty

1. **End-to-end FHE on a live testnet.** Not a slideware concept. Every
   number in the demo video is a real ciphertext on Sepolia, decrypted live
   by Zama's relayer/KMS. Hashes above prove it.
2. **Web2-grade UX.** Reviewers don't have to read JSON, paste hashes, or
   manage encrypted blobs. The demo bar bakes three roles into the page;
   *Reveal* is one signature; *Claim* is one button; *Unlock* is one button.
3. **Real product, not a contract demo.** Multi-tenant, period-based audit,
   per-handle ACLs, idempotent fund/approve, env-baked wallets,
   `/demo` walkthrough, brand system, deterministic film, live recording
   pipeline — every surface a competition reviewer will touch is shipped.
4. **Reproducible.** The README's "Rebuild from scratch" section gets a
   fresh-cloning reviewer to the same final MP4 in ~10 minutes; the
   pre-flight script + `npm run record:en` ensures the recording will
   actually trigger real on-chain confirmations rather than time out.
5. **Open source under BSD-3-Clause-Clear**, matching Zama's own licensing.

## 8. Roadmap

- **v2 — cUSDT (ERC-7984) end-to-end private settlement.** Drop in
  `cUSDTMock` so even the per-claim amount stays encrypted. Vault becomes a
  confidential-token operator.
- **Proof-of-tax-paid SBT.** After `unlockForAudit`, mint a soulbound NFT to
  the auditor containing the encrypted period total + KMS attestation.
- **Per-employee equity vesting** as a parallel `euint64` track on each
  stream.
- **Off-chain provider integrations** (Gusto, Toku) via the `Funded` event so
  corp ops can reconcile fiat→crypto rails.

## 9. License

BSD-3-Clause-Clear, matching Zama's licensing.

---

*Submitted to: **OpenBuild × Zama** confidential-applications bounty (5,000
cUSDT, May 2026).*
