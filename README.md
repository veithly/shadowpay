<p align="center">
  <img src="assets/poster-1920x1080.png" alt="ShadowPay — Confidential Onchain Payroll on Zama FHEVM" width="100%" />
</p>

<h1 align="center">ShadowPay — Confidential Onchain Payroll on Zama FHEVM</h1>

<p align="center">
  <a href="https://sepolia.etherscan.io/address/0xbd16E1209Dd9c64EC087192ecE6595092c59BA13"><img alt="Sepolia" src="https://img.shields.io/badge/Sepolia-PayrollVault%20deployed-E8A317?style=flat-square&logo=ethereum&logoColor=white"></a>
  <img alt="FHEVM" src="https://img.shields.io/badge/Zama%20FHEVM-Solidity%200.8.27-3A2818?style=flat-square">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-1A1611?style=flat-square&logo=next.js">
  <img alt="Hyperframes" src="https://img.shields.io/badge/Hyperframes-HTML%20%E2%80%A2%20GSAP-B8860B?style=flat-square">
  <img alt="License" src="https://img.shields.io/badge/license-BSD--3--Clause--Clear-6E8F2E?style=flat-square">
  <img alt="Bounty" src="https://img.shields.io/badge/OpenBuild%20%C3%97%20Zama-5%2C000%20cUSDT-E8A317?style=flat-square">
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
| **No-wallet walkthrough**| `cd web && npm run dev` → [`/demo`](http://localhost:3000/demo) — feel the full lifecycle in <60s with mock data |
| Sepolia `PayrollVault`   | [`0xbd16E1209Dd9c64EC087192ecE6595092c59BA13`](https://sepolia.etherscan.io/address/0xbd16E1209Dd9c64EC087192ecE6595092c59BA13) |
| Sepolia mock USDT        | [`0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0`](https://sepolia.etherscan.io/address/0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0) |
| Local dev frontend       | `cd web && npm run dev` → http://localhost:3000 |

---

## 45-second product film

<p align="center">
  <a href="assets/demo.mp4">
    <img src="assets/demo-thumbnail.png" alt="ShadowPay product film — click to watch the 45-second explainer (1920×1080 MP4)" width="100%" />
  </a>
</p>

<p align="center">
  <sub><b>The full <a href="assets/demo.mp4">1920×1080 MP4</a></b> is committed alongside an <a href="assets/demo.gif">animated GIF</a> preview. The film is rendered programmatically from a single HTML/GSAP composition with <a href="https://hyperframes.heygen.com">Hyperframes</a> — see <code>video-hyperframes/index.html</code> for the source.</sub>
</p>

---

## 1:53 highlights cut · real Sepolia transactions · English narration

<p align="center">
  <a href="assets/shadowpay-walkthrough-en-2min.mp4">
    <img src="assets/shadowpay-walkthrough-en-2min.gif" alt="ShadowPay 1:53 highlights cut — 7 cinematic clips of the env-baked demo wallets firing four real Sepolia transactions (employer fund, employer reveal, employee 3-tx claim, auditor unlock) with a tight English voiceover." width="100%" />
  </a>
</p>

<p align="center">
  <sub><b>The submission video.</b> <a href="assets/shadowpay-walkthrough-en-2min.mp4">1920×1080 highlights cut (2 min 11 s, 13 MB)</a> — every toast you see is a <b>real Sepolia confirmation</b> (hashes table below). Built by <a href="video-teaser/build_short_cut.py"><code>build_short_cut.py</code></a>: 7 clips sliced out of the 4:43 source recording, re-narrated by Edge-TTS at +12% rate, mixed at -19 LUFS broadcast loudness, captioned with a transparent ivory halo so nothing on the page is obstructed. Want the deep dive instead? See the <a href="#443-deep-dive--full-walkthrough">4:43 deep-dive</a> below.</sub>
</p>

### Verify on Etherscan — every transaction is publicly indexed

The recording captured the following real txs on May 9, 2026 (block range
`10821414..10821422`, ~108 seconds wall-clock). Click any hash to inspect on Sepolia Etherscan:

| Scene | Wallet | Tx hash |
| ----- | ------ | ------- |
| Fund vault          | Employer | [`0xea6eda…7555`](https://sepolia.etherscan.io/tx/0xea6eda0bb2ef890258f3fe3fa5e778414b16f7753c6df3ac235f28f27a5e7555) |
| `requestClaim`      | Employee | [`0x0105a4…2a91`](https://sepolia.etherscan.io/tx/0x0105a4c5771d1e8d046168ef87d47aa8f0d20dbc79ab18290791a491ab7d2a91) |
| `finalizeClaim`     | Employee | [`0x6bbda8…ba0c`](https://sepolia.etherscan.io/tx/0x6bbda864ce672815528ba7162e2ac2babee06aaff1cf02e78025f219ae83ba0c) |
| `unlockForAudit`    | Auditor  | [`0x144b7f…185d`](https://sepolia.etherscan.io/tx/0x144b7fb60c7d8768177bd9504e5fcf8edfce457433f7956bb7438fd162e9185d) |

Run `SCAN_BLOCKS=400 node web/scripts/check-recent-tx.mjs` after any future re-recording to print the new hashes.

---

## 4:43 deep dive · full walkthrough

<p align="center">
  <a href="assets/shadowpay-walkthrough-en.mp4">
    <img src="assets/shadowpay-walkthrough-en.gif" alt="ShadowPay full walkthrough — Playwright drives a real Chromium against the local Next.js app and fires the same four real Sepolia transactions as the highlights cut, plus the problem framing, FHE explainer, demo-bar pop-out, and pre/post screens for each role." width="100%" />
  </a>
</p>

<p align="center">
  <sub>For reviewers who want the full 17-scene narrative: <a href="assets/shadowpay-walkthrough-en.mp4">1920×1080 deep-dive MP4 (4 min 37 s, 30 MB)</a>. Same Sepolia transactions as the highlights cut, plus the problem framing, FHE-vs-status-quo comparison, every page navigation, and every demo-wallet role swap. The Next.js dev badge is hidden for the recording (<code>devIndicators: false</code>) so the chrome stays clean. Per-scene MP3s in <code>video-teaser/_audio_en/</code>, SRT in <code>narration.srt</code>, manifest in <code>narration.txt</code> — the same manifest the recorder honours, so subtitle timing is mathematically aligned to motion. A <a href="assets/shadowpay-teaser-narrated.mp4">3.5-minute Chinese narration with screenshot stills</a> (Spark-TTS-0.5B via Gitee AI) is kept for ZH-language audiences, plus a <a href="assets/shadowpay-teaser.mp4">silent 21-second cut</a> for embeds that ignore audio.</sub>
</p>

<details>
  <summary><sub><b>Rebuild from scratch</b> (≈10 min — ~2 min Edge-TTS · ~4 min recording · ~3 min stitch)</sub></summary>

```bash
# 0. Start the Next.js dev server (it must stay up for the Playwright recorder)
cd web && npx next dev -p 4013 &

# 1. Pre-flight: confirm the demo wallets have ETH, USDT, an active stream
#    and at least one unlockable period on Sepolia. Aborts loudly if not.
node web/scripts/preflight-walkthrough.mjs

# 2. Generate 17 per-scene MP3s + SRT/manifest in the chosen language
#    Default backends: zh→Spark-TTS-0.5B (Gitee AI), en→Edge-TTS Guy Neural
#    Override with SHADOWPAY_TTS={gitee,edge,sapi,auto}
SHADOWPAY_LANG=en python video-teaser/narrate.py

# 3. Drive a real Chromium session against http://localhost:4013 and record
#    all 17 scenes to a single .webm. Each handler respects its scene budget;
#    scenes 6/8/10/14 fire and wait on REAL Sepolia transactions.
SHADOWPAY_LANG=en python video-teaser/record_walkthrough.py

# 4. Transcode .webm → 1080p MP4, mix per-scene narration with adelay,
#    burn subtitles, and produce a 16-second GIF preview.
SHADOWPAY_LANG=en python video-teaser/build_walkthrough.py

# 5. (optional) Build the 1:53 highlights cut from the same source webm —
#    7 cinematic clips, fresh tighter Edge-TTS narration, transparent halo
#    subtitles. This is the asset the README surfaces as the headline video.
python video-teaser/build_short_cut.py

# 6. (optional) Print the actual on-chain tx hashes from the recording window
node web/scripts/check-recent-tx.mjs

# (optional) For the screenshot-based ZH cut instead of a live recording:
SHADOWPAY_LANG=zh python video-teaser/narrate.py
python video-teaser/build_narrated.py
```

Edit `SCENES_EN` / `SCENES_ZH` in `video-teaser/narrate.py` to change the
script and `HANDLERS` in `video-teaser/record_walkthrough.py` to change the
on-page choreography. The pipeline is deterministic and resumable — narration
caches per-scene MP3s on disk, the recorder honours the manifest's exact
scene durations, and the build mixer reads offsets from the same manifest.

</details>

---

## Screens

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/01-hero.png" alt="Landing hero — Encrypted salary streams. Auditors still satisfied." />
      <p align="center"><sub><b>Landing hero</b> — saffron gradient headline, warm ivory glass nav, OpenBuild × Zama bounty pill.</sub></p>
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
      <img src="assets/screenshots/04-features.png" alt="Feature grid: euint64 salary rates, per-handle ACL, time-locked compliance, ZK input proofs, real USDT settlement, multi-tenant vault." />
      <p align="center"><sub><b>Why FHEVM</b> — euint64 rates, per-handle ACL, time-locked compliance, ZK input proofs, real USDT, multi-tenant by design.</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="assets/screenshots/05-final-cta.png" alt="Final CTA — Try the live demo on Sepolia, with deployed PayrollVault contract address and 30-day period / ≥1-day audit-delay parameters." />
      <p align="center"><sub><b>Final CTA</b> — live <code>PayrollVault</code> on Sepolia · <code>euint64</code> · 30-day periods · ≥1 day audit delay.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/06-employer-connect.png" alt="Employer Console wallet connect prompt — Run a confidential payroll." />
      <p align="center"><sub><b>Employer Console</b> — connect prompt → mint USDT → create company → fund → create encrypted streams.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/07-auditor-connect.png" alt="Auditor view wallet connect prompt — Compliance without surveillance." />
      <p align="center"><sub><b>Auditor View</b> — &ldquo;Compliance without surveillance.&rdquo; Time-locked decrypts of per-period aggregates only.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <img src="assets/screenshots/08-demo-employer.png" alt="No-wallet /demo route — Employer step-by-step (create company → top up vault → add employees) with a 'What just happened' explainer panel." />
      <p align="center"><sub><b>/demo · Employer</b> — three guided steps with mocked data and a live &ldquo;Demo state&rdquo; counter.</sub></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/screenshots/09-demo-employee.png" alt="No-wallet /demo route — Employee streams view with two encrypted salary streams, Reveal buttons, and one-tap Claim now." />
      <p align="center"><sub><b>/demo · Employee</b> — two streams, encrypted-by-default, Reveal/Claim simulated locally.</sub></p>
    </td>
    <td width="34%" valign="top">
      <img src="assets/screenshots/10-demo-auditor.png" alt="No-wallet /demo route — Auditor view with one period 'Ready to unlock' and one 'In progress', enforcing the audit-delay rule." />
      <p align="center"><sub><b>/demo · Auditor</b> — granular period-by-period unlocks, audit-delay enforced visually.</sub></p>
    </td>
  </tr>
</table>

> **No wallet, no testnet, no gas.** [`/demo`](http://localhost:3000/demo) reuses the real production UI but
> swaps the chain layer for in-memory mocks so a reviewer can walk all three roles in under a minute. Every
> button labelled &ldquo;Reveal&rdquo;, &ldquo;Claim now&rdquo;, &ldquo;Unlock&rdquo; in the demo maps 1:1 to a real transaction in
> the live consoles linked at the top of the page.

### Verified end-to-end on Sepolia

The screenshots below are not mockups — they were captured during a live walkthrough on Sepolia using the
built-in demo wallets (see [Recording walkthrough](#recording-walkthrough) below). The same `109.31 USDT`
appears in **all three** roles, which is exactly what we want from a confidential payroll system: one truth,
three views, all gated by FHE access control.

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="assets/screenshots/11-live-employer.png" alt="Live Employer Console for ShadowPay Demo Inc — Available to claim 9,890.68 USDT, Committed Payroll 59,981.47 USDT (decrypted), Lifetime Paid 109.31 USDT (decrypted)." />
      <p align="center"><sub><b>Live · Employer</b> — Committed payroll <code>59,981.47 USDT</code>, Lifetime paid <code>109.31 USDT</code>, Available <code>9,890.68 USDT</code> after a real claim.</sub></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/screenshots/12-live-employee.png" alt="Live Employee portal for the demo employee — Yearly Salary 59,981.47 USDT/yr, Available to Claim 0.00 USDT (just claimed), Lifetime Received 109.31 USDT (decrypted)." />
      <p align="center"><sub><b>Live · Employee</b> — Yearly salary <code>59,981.47 USDT/yr</code>, Lifetime received <code>109.31 USDT</code>, just-settled wallet balance.</sub></p>
    </td>
    <td width="34%" valign="top">
      <img src="assets/screenshots/13-live-auditor.png" alt="Live Auditor view for ShadowPay Demo Inc — period #196 unlocked, total paid 109.31 USDT decrypted, six earlier periods still ready to unlock." />
      <p align="center"><sub><b>Live · Auditor</b> — Period <code>#196</code> unlocked, total paid <code>109.31 USDT</code> revealed via KMS — matches the employee&rsquo;s claim exactly.</sub></p>
    </td>
  </tr>
</table>

---

## Recording walkthrough

> **Recording your own demo video?** A polished voiceover-ready script with
> per-scene timings is in [`docs/recording-script.md`](docs/recording-script.md),
> and the technical setup (OBS / QuickTime config, font, output size,
> post-production) is in [`docs/recording-setup.md`](docs/recording-setup.md).
> Both are already calibrated to the exact flow below.

Reviewers can reproduce the entire flow in under three minutes from a fresh clone.
The frontend ships with **built-in demo wallets** (Employer, Employee, Auditor) so there&rsquo;s no MetaMask
choreography &mdash; pick a role from the floating bar in the bottom-right and the page reconnects in <1s.

```bash
# 1. Generate + fund three Sepolia demo wallets from your contracts/.env private key.
#    (Writes web/.env.local with three NEXT_PUBLIC_DEMO_PK_* keys — never commit it!)
cd web && npm run setup-demo-wallets

# 2. Start the dev server.
npm run dev   # http://localhost:3000
```

Then in the browser:

| Step | Role | What to do | Where the number lives |
|------|------|------------|------------------------|
| 1 | Employer | Click the floating *Demo · Employer* pill → expand → **Employer**. Mint test USDT (faucet card). | `0x28B4…5116` shows up in the header. |
| 2 | Employer | Hit **+ New company** &rarr; the auditor field is **pre-filled** with the demo auditor address. Pick a 5-min period for fast feedback. | New row appears in the &ldquo;My companies&rdquo; sidebar. |
| 3 | Employer | Select the new company &rarr; **Top up the vault** with 10,000 USDT (one approve, one fund). | *Available to claim* shows `10,000.00 USDT`. |
| 4 | Employer | **Streams &rarr; New stream** &rarr; the employee field is pre-filled. Set 60,000 USDT/yr for one year. | A new row in the streams table; *Committed payroll* turns into a Reveal button. |
| 5 | Employer | Click **Reveal** on Committed payroll &rarr; one EIP-712 signature, no JSON, no hash. | Cleartext renders inline (`59,981.47 USDT`). |
| 6 | Employee | Bottom-right pill &rarr; **Employee**. The header switches to `0xE58b…F09b`. Click **Claim now**. | One tap fires `requestClaim` &rarr; KMS publicDecrypt &rarr; `finalizeClaim`. USDT lands in the wallet. |
| 7 | Employee | Click **Reveal** on Lifetime received. | Cleartext renders (`109.31 USDT`). |
| 8 | Auditor | Bottom-right pill &rarr; **Auditor** &rarr; pick the company &rarr; **Unlock** any closed period &rarr; **Reveal**. | Period total decrypts to the same `109.31 USDT`. |

The three screenshots above (`11/12/13-live-*.png`) are exactly what you should see at the end of steps 5, 7, 8.
If a Reveal returns a relayer hiccup, the UI now silently retries once before showing an error &mdash; tap again
if you ever see a red pill. **You should never see a JSON object, raw hash, or hex handle in the user-facing
flow.**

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
│   │   ├── PayrollVault.sol      # Core multi-tenant confidential payroll vault
│   │   └── MockUSDT.sol          # Local-only mintable USDT (Sepolia uses Zama's)
│   ├── deploy/01_deploy.ts
│   ├── tasks/PayrollVault.ts
│   ├── test/PayrollVault.ts
│   └── hardhat.config.ts
├── web/                   # Next.js 16 + Tailwind v4 + RainbowKit/wagmi (Ivory + Saffron)
│   ├── src/app/                  # App Router routes
│   │   ├── page.tsx              # Landing
│   │   ├── employer/             # Employer console
│   │   ├── employee/             # Employee portal
│   │   └── auditor/              # Auditor view
│   ├── src/components/           # UI primitives + EncryptedBalance + Site chrome + BrandMark
│   ├── src/lib/                  # Zama relayer wrapper, contracts ABIs, hooks
│   └── scripts/marketing/        # Standalone HTML used to render poster/og/tile via Chrome headless
├── video-hyperframes/     # 45s explainer film (Hyperframes · HTML + GSAP + Tailwind)
│   ├── index.html                # Single-file composition with 5 scenes + seeded PRNG
│   ├── package.json              # `npm run dev` / `check` / `render`
│   └── demo.mp4                  # Last rendered MP4 (also copied to assets/demo.mp4)
└── assets/                # Brand kit consumed by README + the Next.js app
    ├── logo.svg, logo-wordmark.svg
    ├── poster-1920x1080.png, og-card-1200x630.png, social-tile-1080x1080.png
    ├── screenshots/01..07-*.png
    ├── demo.mp4, demo.gif, demo-thumbnail.png
    └── README.md                 # Asset map + regeneration recipes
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

### 4. Re-render the explainer film (optional)

```bash
cd video-hyperframes
npm run dev      # live preview at http://localhost:3002
npm run check    # lint + validate + visual inspect
npm run render   # writes ./demo.mp4 (1920×1080, 30 fps, 45 s)
```

`render` is fully programmatic — no After Effects, no manual screen
recording. Hyperframes spawns headless Chrome workers (auto-downloaded into
`~/.cache/hyperframes`), drives the GSAP timeline frame-by-frame, and pipes the
PNG sequence through FFmpeg. Cipher scrambles use a seeded mulberry32 PRNG so
renders are byte-identical across machines.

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
- **Tailwind CSS 4** + a hand-rolled **Ivory + Saffron** warm light glassmorphism design system (declared as CSS custom properties in `web/src/app/globals.css`).
- **wagmi 2 / viem 2** for blockchain reads/writes.
- **@rainbow-me/rainbowkit 2** (`lightTheme`) for wallet UX.
- **@zama-fhe/relayer-sdk 0.4** for browser-side encryption + user/public decrypt round-trips.
- **Hyperframes 0.5** (`HTML + GSAP + Tailwind` → MP4) for the 45-second explainer film. The whole composition is a single deterministic `index.html` rendered via headless Chrome and stitched with FFmpeg.

### Design system — Ivory + Saffron

| Token            | Value      | Where it shows up                                               |
| ---------------- | ---------- | --------------------------------------------------------------- |
| `--bg`           | `#F5EFE0`  | Page background (warm ivory)                                    |
| `--surface`      | `#FAF6EC`  | Cards, footer, mockups                                          |
| `--surface-2/3`  | `#EFE7D2` / `#E8DDC2` | Pills, hover states, table headers                  |
| `--border`       | `#E5DCC4`  | Hairline rules                                                  |
| `--primary`      | `#E8A317`  | Saffron — primary CTAs, brand mark gradient                     |
| `--primary-deep` | `#B8860B`  | Saffron deep — hovered CTAs, brand mark stop                    |
| `--accent`       | `#3A2818`  | Walnut — headline, brand mark shield interior                   |
| `--text-1/2/3`   | `#1A1611` / `#4A3E30` / `#6B5D4A` | Espresso → cocoa → caramel text ramp     |
| `--success`      | `#6E8F2E`  | Healthy-state badges, claim "42.91 USDT" reveal                 |
| `--danger`       | `#B33A2C`  | Status-quo "Public · Anyone can see" leak banner                |

---

## Roadmap

- **v2 — cUSDT (ERC-7984) end-to-end private settlement.** Replace plain USDT with `cUSDTMock` so even the per-claim amount stays encrypted; the vault becomes a confidential token operator.
- **Quarterly proof-of-tax-paid SBT.** After `unlockForAudit`, the contract mints a soulbound NFT to the auditor that contains the encrypted period total + signed attestation.
- **Per-employee equity vesting** as a parallel `euint64` track on each stream.
- **Off-chain payroll provider integrations** (Gusto, Toku) via the `Funded` event so corp ops can reconcile fiat→crypto rails.

---

## License

BSD-3-Clause-Clear, matching Zama's licensing.
