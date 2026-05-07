# Architecture

This document explains the ShadowPay design choices, the FHE primitives used,
and the trust assumptions behind the public-decrypt claim flow.

## High-level diagram

```
                  ┌──────────────────────────┐
                  │      Next.js Frontend     │
                  │  (employer / employee /   │
                  │      auditor consoles)    │
                  └─────────────┬─────────────┘
                                │
            ┌───────────────────┼───────────────────┐
            ▼                   ▼                   ▼
   wagmi / viem        @zama-fhe/relayer-sdk     RainbowKit
   (read/write tx)     (FHE encrypt + decrypt)   (wallet UX)
            │                   │                   │
            ▼                   ▼                   ▼
     Sepolia node ──────►   Zama Relayer  ◄─── KMS / Coprocessors
            │                   │
            └───────► PayrollVault.sol ◄──────────┘
                          │
                          ▼
                  Sepolia mock USDT
```

## Roles and trust

| Role     | Trusted to                          | NEVER trusted with                       |
| -------- | ----------------------------------- | ---------------------------------------- |
| Employer | Sign company creation + funding tx  | See encrypted balances of competitors    |
| Employee | Sign claim transactions             | Affect aggregate company encrypted state |
| Auditor  | Sign `unlockForAudit` for closed periods | See live or future periods            |
| KMS      | Sign decryption of `makePubliclyDecryptable` handles | Forge handles               |

All on-chain enforcement is done by `PayrollVault.sol`. There is no privileged owner / admin role on the vault itself.

## Storage layout

```
PayrollVault
├── Company[]        // owner, auditor, audit policy + 3 encrypted aggregates
├── Stream[]         // employee, window + 3 encrypted balances
├── periodPaid[companyId][periodId]      → euint64
├── streamPeriodPaid[streamId][periodId] → euint64
└── periodUnlocked[companyId][periodId]  → bool
```

Encrypted aggregates are initialised to `FHE.asEuint64(0)` to avoid the
"uninitialized handle" revert pattern that bites first-time FHEVM users.

## Encrypted-input flow (employer creates a stream)

```
Employer wallet           Browser SDK              Vault contract        Coprocessors
 │                            │                          │                     │
 │  click Create Stream       │                          │                     │
 ├───────────────────────────►│                          │                     │
 │                            │ encrypt rate (u64)       │                     │
 │                            │ + ZKP of plaintext       │                     │
 │ sign tx with handle+proof  │                          │                     │
 │◄───────────────────────────┤                          │                     │
 ├──────────────────────────────────────────────────────►│                     │
 │                            │                          │ FHE.fromExternal()  │
 │                            │                          │ verifies input proof│
 │                            │                          │ + ACL writes        │
 │                            │                          │                     │
```

Because the proof binds `handle` to `(contract, employer)`, a malicious second
employer cannot replay another company's ciphertext.

## Claim flow (3-step public decrypt)

```
Employee wallet     Vault contract          Zama Relayer           KMS Coprocessors
 │                      │                        │                       │
 │ requestClaim         │                        │                       │
 ├─────────────────────►│ accrue + makePublicly… │                       │
 │ tx hash              │                        │                       │
 │◄─────────────────────┤                        │                       │
 │                      │                        │                       │
 │  publicDecrypt(handle)─────────────────────►│                       │
 │                      │                        │  KMS aggregation      │
 │                      │                        ├──────────────────────►│
 │                      │                        │  Threshold signatures │
 │                      │                        │◄──────────────────────┤
 │  cleartext + proof◄─────────────────────────┤                       │
 │                      │                        │                       │
 │ finalizeClaim(value, proof)                  │                       │
 ├─────────────────────►│ FHE.checkSignatures()  │                       │
 │                      │ USDT.transfer(employee)│                       │
 │ tx hash              │ encrypted bookkeeping  │                       │
 │◄─────────────────────┤                        │                       │
```

Step 2 happens off-chain; step 3 brings the cleartext + KMS proof back on-chain
where `FHE.checkSignatures(handles, abi.encode(cleartext), proof)` re-verifies
that the claimed amount is the exact decryption of the publicly-decryptable
handle. A malicious employee cannot inflate `cleartextAmount` because the
signature check would revert.

## Auditor unlock flow

```
Auditor wallet      Vault contract          Zama Relayer
 │                      │                        │
 │ unlockForAudit       │                        │
 │ (companyId,periodId, │                        │
 │  streamIds[])        │                        │
 ├─────────────────────►│ require time elapsed   │
 │                      │ FHE.allow(periodPaid,  │
 │                      │           auditor)     │
 │                      │ FHE.allow(streamPeriod │
 │                      │   Paid[i], auditor)    │
 │ tx hash              │                        │
 │◄─────────────────────┤                        │
 │                      │                        │
 │  userDecrypt(handles) ──────────────────────►│
 │                      │                        │ EIP-712 + KMS thresh
 │  cleartexts ◄──────────────────────────────┤
```

Once `unlockForAudit` is called the ACL grants are **permanent** for that
period — the auditor can re-decrypt on demand without further on-chain calls.
But future periods always require a fresh `unlockForAudit` after their own delay.

## Why per-claim plaintext (and not full cUSDT yet)

The MVP intentionally uses public USDT for settlement. This is the same trade-off
ZCash makes for *transparent* withdraws: **the act of moving funds reveals the
amount**, but everything *before and after* stays sealed.

A v2 with cUSDT (ERC-7984 confidential ERC-20) is sketched in the
[`README` roadmap](../README.md#roadmap). The contract refactor is small — the
`finalizeClaim` USDT transfer becomes a `cUSDT.confidentialTransfer` call with
an encrypted amount derived from `s.accrued` directly, eliminating the
public-decrypt step entirely. We left it out of MVP because:

1. Zama's `cUSDTMock` on Sepolia is opt-in (need a wrap step) and we wanted the
   demo to run without that friction.
2. Without the public-decrypt step, the auditor unlock becomes the *only* path
   to revealing aggregate spend, which is actually a stronger story — but
   removes the visible "magic moment" judges can see in 2 minutes.

## File-by-file map

```
contracts/
├── contracts/PayrollVault.sol     ── core vault, ~470 lines, fully commented
├── contracts/MockUSDT.sol         ── 1m-per-call public faucet ERC-20
├── deploy/01_deploy.ts            ── auto-uses Sepolia mock when --network sepolia
├── tasks/PayrollVault.ts          ── Hardhat CLI helpers (print, fund, …)
└── test/PayrollVault.ts           ── unit tests for encrypted math, audit window

web/src/
├── app/
│   ├── layout.tsx                 ── theme + RainbowKit + Toaster
│   ├── page.tsx                   ── landing
│   ├── employer/page.tsx          ── full console (CSV import, fund, streams)
│   ├── employee/page.tsx          ── decrypt + 3-step claim
│   └── auditor/page.tsx           ── unlock + decrypt periods
├── components/
│   ├── ui.tsx                     ── Button, Card, Pill, Stat, Input, …
│   ├── encrypted-balance.tsx      ── reusable FHE handle → cleartext chip
│   ├── site-header.tsx            ── glass nav with RainbowKit ConnectButton
│   ├── site-footer.tsx
│   └── connect-prompt.tsx
└── lib/
    ├── contracts.ts               ── ABIs + Sepolia addresses
    ├── wagmi.ts                   ── RainbowKit + wagmi config
    ├── zama.ts                    ── lazy relayer SDK wrapper
    ├── hooks.ts                   ── useCompanies* / useStreams* via getLogs
    └── utils.ts                   ── USDT formatting, time, address shorten
```
