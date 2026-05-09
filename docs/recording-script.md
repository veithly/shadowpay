# ShadowPay — Demo Recording Script

> Target length **2:30 – 3:00**. Suitable for the OpenBuild submission video,
> Twitter / X embed, or a Loom-style walkthrough. Every cleartext number you
> see in this script is a real Sepolia value pulled from the screenshots in
> `assets/screenshots/11-live-employer.png` → `13-live-auditor.png`.

---

## How to use this document

1. Read **Setup** once — you only need to do this the first time.
2. Practise the flow **without recording** (90 seconds end-to-end is the goal).
3. Open OBS / QuickTime, paste the script into a teleprompter or Notion side-pane.
4. Each scene below has:
   - **⏱ Time on screen** — how long that beat should last.
   - **🎬 What to do** — the literal click sequence.
   - **🎙 Voiceover** — copy-paste-able narration.
   - **🎯 What to point out** — what the viewer must notice.

---

## Setup (one-time, ~5 minutes)

```bash
# in repo root
cd web
npm install              # if you haven't already
npm run setup-demo-wallets   # generates web/.env.local with 3 funded keys
npm run dev              # http://localhost:3000
```

In the browser:

- Window size: **1280 × 800** (matches the screenshot aspect; keep the recording crop tight to the browser viewport).
- Zoom: **100 %**.
- Theme: **light** (the Ivory + Saffron palette is calibrated for light mode).
- Open the dev tools panel? **No** — close it for the recording.
- Make sure you can see the floating **Demo · &lt;Role&gt;** pill in the bottom-right.

---

## Cold-open beat (optional — 0:00 – 0:05)

If you want a hook frame *before* the live recording starts, stitch in
`assets/screenshots/01-hero.png` for 5 seconds with the script:

> *“Salaries are private. Block explorers are not. ShadowPay closes that gap.”*

---

## Scene 1 — The pitch (0:05 – 0:20) · 15 s

🎬 **Action**
- Land on `http://localhost:3000`.
- Slowly scroll the home page from top to the “three roles” band.

🎙 **Voiceover**
> *“ShadowPay is confidential payroll on Ethereum. The chain sees who’s paid
> and the total liquidity in the vault — that’s it. Salaries, individual
> payouts and reporting periods stay encrypted under Zama’s FHE. Three actors
> — employer, employee, auditor — each get exactly the view they need.”*

🎯 **Point out**
- Saffron-on-ivory branding (this is the Ivory + Saffron palette).
- The floating **Demo · Employer** pill in the bottom-right — call it out
  explicitly: *“We ship built-in demo wallets so you can try every role
  without MetaMask choreography.”*

---

## Scene 2 — Employer console (0:20 – 0:50) · 30 s

🎬 **Action**
1. Click **Employer** in the top nav.
2. Click the **+ New company** button.
3. Show the form — emphasise the auditor field is **already pre-filled**
   with `0xaC00…1e88`. Type a company name (e.g. “Demo Co”). Choose a
   5-minute period for fast feedback. Click **Create**.
4. After the tx, click into the new company → **Top up the vault** with
   `10,000` USDT. One approve, one fund. (Use the **10,000** chip.)
5. Switch to the **Streams** tab → **+ New stream**. Employee field is
   pre-filled with `0xE58b…F09b`. Type `60000` USDT/yr. Click
   **Encrypt & start stream**.
6. Click **Reveal** on the *Committed payroll* stat box.

🎙 **Voiceover**
> *“As an employer, the form fields are pre-populated with the demo
> auditor and demo employee — no copy-pasting hex strings. Funding is one
> approve, one transfer. Creating a stream encrypts the salary rate
> client-side and posts only the ciphertext on chain. When I want to see
> my own committed payroll, one signature and Zama’s relayer hands me back
> the cleartext. No JSON, no handles.”*

🎯 **Point out**
- The committed-payroll number reveals to **`59,981.47 USDT`** (a
  full-year stream with a tiny rounding loss because the contract works
  in seconds).
- The page never asks you to paste `0x…` anything.
- Reference screenshot: `assets/screenshots/11-live-employer.png`.

---

## Scene 3 — Switch to Employee (0:50 – 0:55) · 5 s

🎬 **Action**
1. Click the **Demo · Employer** pill in the bottom-right.
2. Click **Employee** in the dropdown.
3. Wait ~1 second — the header re-binds to `0xE58b…F09b` and the page
   re-renders.

🎙 **Voiceover**
> *“Switching role is a single click — no MetaMask popup, no signature
> dance, just an in-browser Sepolia signer that the framework swaps under
> the hood.”*

🎯 **Point out**
- Reference screenshot: `assets/screenshots/14-demo-bar-expanded.png`.

---

## Scene 4 — Employee claim (0:55 – 1:30) · 35 s

🎬 **Action**
1. Click **Employee** in the top nav.
2. The page lists this employee’s streams. Find “ShadowPay Demo Inc”.
3. Click **Claim now**.
4. The button cycles through stages: *signing → request → decrypt → settle*.
   Don’t skip — this is the most powerful frame: the user is watching
   ciphertext become plaintext.
5. After the toast: click **Reveal** on *Lifetime received*.

🎙 **Voiceover**
> *“As the employee, I can see I’ve got a stream running. The ‘Claim now’
> button kicks off three transactions in sequence: an on-chain
> request that asks the smart contract to expose the just-accrued amount,
> a public decryption via Zama’s KMS, and a settlement transfer that lands
> real USDT in my wallet. I never had to read a hash, copy a handle, or
> understand FHE. I just hit one button.”*

🎯 **Point out**
- *Lifetime received* reveals **`109.31 USDT`** — same number we’ll see
  in the auditor’s view in 30 seconds.
- The wallet balance (top-right) ticks up immediately after the claim.
- Reference screenshot: `assets/screenshots/12-live-employee.png`.

---

## Scene 5 — Switch to Auditor (1:30 – 1:35) · 5 s

🎬 **Action**
1. Click the **Demo · Employee** pill.
2. Click **Auditor**.

🎙 **Voiceover**
> *“Now I’m the auditor — a tax authority, a compliance officer, a board
> member. I’m delegated to two companies but I’ve never been able to see
> a single individual salary.”*

🎯 **Point out**
- Header re-binds to `0xaC00…1e88` instantly.
- Reference screenshot: `assets/screenshots/16-auditor-postswap.png`.

---

## Scene 6 — Auditor unlock (1:35 – 2:10) · 35 s

🎬 **Action**
1. Click **Auditor** in the top nav.
2. Sidebar shows two delegated companies. Click **ShadowPay Demo Inc**.
3. Period table appears — one row per closed reporting period.
   Click **Unlock** on any *Ready to unlock* row (e.g. `#196`).
4. Wait for the on-chain confirmation. Status flips to *Unlocked*.
5. Click **Reveal** in the now-active *Total paid* cell.

🎙 **Voiceover**
> *“Each closed reporting period is a sealed box. After the audit-delay
> elapses, I can unlock one period — and only that period — with a single
> wallet signature. The contract grants me a per-period decryption key,
> Zama’s KMS hands me back the cleartext, and I see the total payroll
> for those five minutes.”*

🎯 **Point out**
- The decrypted total is **`109.31 USDT`** — the same number the
  employee just claimed. *“One truth, three views.”*
- Earlier and later periods stay sealed — drag-highlight them on screen
  to drive the point home.
- Reference screenshot: `assets/screenshots/13-live-auditor.png`.

---

## Scene 7 — Closer (2:10 – 2:30) · 20 s

🎬 **Action**
- Cut back to the home page.
- Optional: open the README in another tab and scroll the *Verified
  end-to-end on Sepolia* gallery (the three live screenshots side by side).

🎙 **Voiceover**
> *“ShadowPay turns confidential payroll into a Web2-grade product. Every
> stream rate, every claim, every period total is FHE-encrypted on
> Ethereum, but every interaction in the UI is one click and one signature.
> All of this runs today, on Sepolia, against real Zama contracts —
> repo and live demo are linked below. Built for the OpenBuild × Zama
> bounty.”*

🎯 **Point out**
- Hero copy.
- The CTA badge that says “Built for the OpenBuild × Zama bounty”.

---

## Editing checklist

- [ ] Cut to a `1080p` (or `1920×1080`) export with the title card you used
      for the cold open at the start (3 sec).
- [ ] Add a subtitle track using the voiceover script verbatim — accessibility
      and Twitter autoplay both reward you.
- [ ] Use the **B-roll** screenshots for any pause/zoom-in beats:
      11/12/13-live and 14-demo-bar-expanded.
- [ ] Final outro card: ShadowPay logo + GitHub URL + the bounty mention.
- [ ] Export at **30 fps** to keep file size friendly under 25 MB for X.

---

## Common pitfalls when recording

| Symptom | Fix |
|--------|-----|
| Reveal flashes a red toast for ~1 second then resolves | The new auto-retry handles transient relayer hiccups silently. If you still see the toast, the retry succeeded — you can either accept it as “realistic web3 friction” or re-record that take. |
| Demo bar dropdown stays open after a swap | Click anywhere outside it. The bar already auto-closes after a successful swap as of commit `1656432`. |
| `Connect Wallet` flashes between role swaps | Earlier bug, fixed in `1656432` (now `await disconnectAsync` → `await connectAsync`). Pull latest. |
| Companies on `/employer` take ~30 s to load | You’re on a stale build. The current `FROM_BLOCK` is `10_800_000n` and load is &lt;1 s. |

---

*Last updated:* 2026-05-09 · *Author note:* Numbers in this script (`109.31`,
`59,981.47`, `9,890.68`) reflect the demo data at the time of writing. If you
re-bootstrap the demo wallets and run a fresh cycle, the magnitudes will
change but the **shape** of the flow — three roles, three matching numbers —
stays identical.
