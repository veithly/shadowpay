# Task Plan: ShadowPay — Confidential Onchain Payroll on Zama FHEVM

## Goal
Ship a winning submission for the Zama 5000 cUSDT bounty (deadline May 10 23:59 AOE):
a fully working dApp where employers create encrypted-rate salary streams, employees
claim privately, and a tax auditor unlocks per-period aggregates after a delay window.

## Phases
- [x] Phase 1: Research challenge + Zama docs, pick concept (ShadowPay)
- [x] Phase 2: Bootstrap monorepo (`contracts/` Hardhat + FHEVM, `web/` Next.js 16)
- [x] Phase 3: Write `PayrollVault.sol` + `MockUSDT.sol`, compile clean
- [x] Phase 4: Hardhat tests (5/5 pass on FHEVM mock)
- [x] Phase 5: Deploy script wired to Sepolia mock USDT
- [x] Phase 6: Wire `PRIVATE_KEY` from `contracts/.env` into hardhat.config
- [x] Phase 7: Deploy `PayrollVault` to Sepolia → **0xbd16E1209Dd9c64EC087192ecE6595092c59BA13**
- [x] Phase 8: Frontend dependencies installed (Next 16, Tailwind 4, wagmi, RainbowKit, Zama relayer SDK)
- [x] Phase 9: Design system researched + captured in `notes.md`
- [x] Phase 10: Next.js providers + theme + nav (RainbowKit + wagmi + Tailwind v4 + glassmorphism)
- [x] Phase 11: Landing page (hero, comparison table, three role cards, ciphertext mockup)
- [x] Phase 12: Employer Console (create company, fund, CSV import, encrypted aggregates view)
- [x] Phase 13: Employee Portal (private accrued balance via FHE user-decrypt, 3-step claim flow)
- [x] Phase 14: Auditor View (period unlock + decryption of unlocked period totals)
- [x] Phase 15: ~~Backend relayer proxy route~~ — not needed; SDK uses Sepolia preset directly
- [x] Phase 16: README + ARCHITECTURE + DEPLOYMENT + DEMO_SCRIPT all written
- [ ] Phase 17: Manual end-to-end on Sepolia + record demo video (user task)

## Key Questions
1. How do we cleanly avoid npm install hangs on this Windows box? → batch + --prefer-offline + retries (worked)
2. Does the contract API match the on-chain `@zama-fhe/relayer-sdk` calls used by the new SDK? → Yes, we use `requestClaim` + `publicDecrypt` + `finalizeClaim` flow per oracle.md
3. Can the Sepolia mock USDT be minted by anyone? → Yes, `mint(to,amount)` capped at 1M per call (per Zama docs).

## Decisions Made
- Concept: ShadowPay confidential payroll with auditor time-lock window (max scoring on innovation+compliance)
- Networks: Sepolia for prod demo, Hardhat mock for tests
- Funding asset: Zama Sepolia mock USDT at `0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0`
- Settlement model: Plain USDT payouts via public decryption (ZCash transparent withdraw model). Note this honestly in docs, sketch v2 with cUSDT.
- Stack: Next.js 16 App Router + TS + Tailwind v4 + RainbowKit + wagmi + @zama-fhe/relayer-sdk 0.4 + Framer Motion + Sonner toasts
- SDK: chose `@zama-fhe/relayer-sdk` over the React SDK for stability + smaller bundle. Lazy-loaded in `lib/zama.ts` to keep WASM out of SSR.
- Next 16 quirk: must specify `serverExternalPackages` and an empty `turbopack: {}` to avoid Turbopack/webpack conflict warnings.
- TypeScript target bumped to `ES2020` so we can use BigInt literals freely.

## Status
**Done** — all 16 build phases complete, dev server confirmed serving 4 routes
(landing, employer, employee, auditor) at HTTP 200. Final phase 17 is the
user's manual demo recording.

## Submission checklist
- [x] Live contract on Sepolia (`0xbd16E1209Dd9c64EC087192ecE6595092c59BA13`)
- [x] Open-source repo with README + ARCHITECTURE + DEPLOYMENT
- [x] Demo script (2-min, real-person)
- [x] FHE-correct ACL: per-handle employer/employee + auditor time-lock
- [x] Compliance story (per-period unlock, no admin override)
- [x] Innovation: multi-tenant encrypted aggregates + ZK input proofs
- [ ] Manual recording (user task)
- [ ] Submit on OpenBuild challenge page (user task)
