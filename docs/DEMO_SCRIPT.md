# Demo video script (≈ 2 minutes, real-person delivery)

> Goal: convince judges in 120 seconds that ShadowPay is the *only* onchain
> payroll where salaries are sealed end-to-end yet auditors stay satisfied.

## Pre-recording checklist

- [ ] 3 funded Sepolia wallets ready in MetaMask: **Employer**, **Employee**, **Auditor** (each with ~0.05 ETH).
- [ ] Browser zoom 90% so the dashboard fits in 1080p.
- [ ] Open three Chrome profiles, one per role, so wallet state never collides on screen.
- [ ] Mic levels checked, room quiet.
- [ ] Block out 4 minutes of recording — you'll cut down to 2.

## Script

### 00:00 – 00:15 · The stage

> *On-screen: Landing page hero scrolling slowly.*
> 
> "I'm Ricky. Today, every onchain payroll forces founders to choose between leaking salaries on a public blockchain — or trusting a centralised SaaS that owns your team's compensation database. I'm going to show you the third option."

### 00:15 – 00:30 · The problem

> *Switch to the comparison table on the landing page.*
>
> "Public chain payroll leaks every raise to your competitors. Off-chain SaaS leaks everything to whoever runs the database. Neither gives a tax authority any cryptographic proof."

### 00:30 – 00:55 · Employer setup

> *Open Employer Console. Connect Employer wallet.*
>
> "I'm the CFO of Acme Labs. I create a tenant, designate the auditor wallet, set a 1-day audit delay for this demo, and a 30-day reporting period."
>
> *Click Create company → wait for tx confirmation.*
>
> "Now I'll fund the vault with 50,000 USDT. Notice two numbers update side by side — the *public* liquidity and the *encrypted* `fundedTotal` aggregate. Anyone reading the chain can verify solvency, but nobody can read the encrypted aggregate except me."
>
> *Click Mint → Approve → Fund.*

### 00:55 – 01:15 · Encrypted stream creation

> *Switch to the New stream tab.*
>
> "Here's the punchline. I'm hiring an engineer at 60,000 USDT a year. When I click submit, the salary rate is encrypted **in my browser** with Zama's FHE public key, and only the ciphertext plus a zero-knowledge proof of plaintext knowledge ever touch the chain."
>
> *Submit. Show toast: "Encrypting salary rate locally with FHE…" → "Sending tx".*
>
> *Once mined, point at the Streams table:* "The rate column shows the on-chain ciphertext handle. No one — not the chain, not me right now without my MetaMask — can read this."

### 01:15 – 01:35 · Employee experience

> *Switch to Employee profile + portal.*
>
> "I'm the engineer. Here's my stream. Watch — I click Decrypt, sign one EIP-712 message, and Zama's threshold KMS gives me cleartext locally. My co-workers see a different ciphertext than I do — they can't decrypt mine."
>
> *Click Decrypt on encrypted accrued.*
>
> "Now I'll claim. Three steps run automatically: on-chain accrue, public-decrypt via Zama relayer, settle USDT."
>
> *Click Claim. Highlight the 3-dot progress bar. Toast: "Claimed N USDT".*

### 01:35 – 01:55 · Auditor view

> *Switch to Auditor profile + view.*
>
> "Now imagine a year has passed. I'm a tax auditor assigned to Acme Labs. I see a list of closed periods. The one before this one is past its audit delay — I click Unlock."
>
> *Tx confirms. Encrypted period total chip appears.*
>
> "I get permanent ACL on this period's encrypted total — and only this period. I sign one decrypt message and read 50,000 USDT, exactly what was paid in Q1. Earlier and later periods stay sealed forever. There is no admin override."

### 01:55 – 02:00 · Close

> *Switch back to landing page hero.*
>
> "ShadowPay. Confidential payroll, satisfied auditors. Built on Zama FHEVM. Live on Sepolia today. Try it yourself — link below. Thank you."

## Video editing notes

- Use a 2-camera setup: cam-A is your face top-right (small), cam-B is browser screen.
- Add captions for every wallet name change ("Employer · 0xA1…", "Employee · 0xB2…").
- Highlight ciphertext handles with a subtle yellow box on first appearance.
- Keep music below -25 dB so narration is clear.
- Export 1080p, ≤ 100 MB MP4, with the GitHub URL pinned in the lower-third for the last 5 seconds.
