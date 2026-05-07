# Notes: ShadowPay Build

## Sources

### Source 1: OpenBuild Challenge
- URL: https://openbuild.xyz/learn/challenges/2095330503
- Prize: 5000 cUSDT total, 5 winners × 1000 each
- Deadline: May 10 23:59 AOE
- Required: working dApp (contract + frontend) + docs + 2-min real-person video
- Judging: Innovation, Compliance awareness, Real-world potential, Technical implementation, Product maturity, Usability

### Source 2: Zama Protocol Docs
- URL: https://docs.zama.ai/protocol  ·  https://docs.zama.org/protocol
- FHEVM v0.9 used for ShadowPay
- Inherit `ZamaEthereumConfig` from `@fhevm/solidity/config/ZamaConfig.sol`
- Encrypted types: `euint64` for amounts, `euint8/16/32/64/128/256`, `ebool`
- Operations: `FHE.add/sub/mul/min/max/select/eq/lt/le/gt/ge` — scalar mul preferred for gas
- ACL: `FHE.allow(handle, addr)`, `FHE.allowThis(handle)`, `FHE.allowTransient`, `FHE.makePubliclyDecryptable`
- Encrypted inputs: `externalEuintXX` + `bytes inputProof`, validate via `FHE.fromExternal`
- Public decryption: 3-step flow — `makePubliclyDecryptable` → off-chain `publicDecrypt` → on-chain `checkSignatures`
- Sepolia mock USDT (underlying of cUSDTMock): 0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0 — anyone can mint up to 1M per call
- cUSDTMock confidential wrapper: 0x4E7B06D78965594eB5EF5414c357ca21E1554491

### Source 3: Zama SDK / React SDK
- Packages: `@zama-fhe/sdk`, `@zama-fhe/react-sdk`
- Browser uses Web Worker + WASM + IndexedDB → must be Client Components in Next.js
- Backend proxy required for relayer auth: `/api/relayer/<chainId>`
- Key React hooks: `useEncrypt`, `useUserDecrypt`, `useAllow`, `usePublicDecrypt` (for our claim flow)
- For our custom contract (not ERC-7984), we use the low-level encrypt/decrypt + viem/ethers writes

## Synthesized Findings

### Smart Contract Architecture
- One `PayrollVault` is multi-tenant: any caller can be a Company owner
- Each Company stores `auditor`, `auditDelay`, `periodLength`, `genesis`, encrypted aggregates
- Each Stream stores encrypted `ratePerSecond`, `accrued`, `paidLifetime` + plain timestamps
- Period buckets: `periodPaid[companyId][periodId]` and `streamPeriodPaid[streamId][periodId]`
- Auditor unlock: `unlockForAudit(companyId, periodId, streamIds[])` allows ACL grant only after `periodEnd + auditDelay`

### Frontend Architecture
- Next.js 16 App Router + TypeScript + Tailwind v4
- Pages: `/` (landing), `/employer`, `/employee`, `/auditor`
- Backend route: `/api/relayer/[chainId]` proxies relayer calls (keeps API key server-side)
- Providers: WagmiProvider → QueryClientProvider → RainbowKitProvider → ZamaProvider
- All FHE-touching components must have `"use client"` directive
- Theme: shadcn/ui-style + Framer Motion entrance animations + dark mode default

### UI/UX Design System (per /ui-ux-pro-max research)

**Style stack:** Dark Mode (OLED-first) base + Glassmorphism cards + Flat data viz
- Base: deep slate background, high WCAG AAA contrast text
- Glass cards: `backdrop-blur-xl bg-white/[0.04]` over hero gradient (subtle Zama-yellow + violet glow)
- Respect `prefers-reduced-motion` for all Framer Motion enters

**Color palette (Fintech/Crypto):**
| Token | Hex | Use |
|---|---|---|
| `bg` | `#0F172A` | page background |
| `surface` | `#0B1220` | cards / panels |
| `border` | `#1F2A44` | hairlines |
| `primary` | `#F59E0B` (amber) | brand / CTA hover halo (Zama-aligned) |
| `secondary` | `#FBBF24` | highlight |
| `accent` | `#8B5CF6` (violet) | CTA buttons / badges |
| `info` | `#38BDF8` | encrypted-data badges |
| `success` | `#22C55E` | claim success |
| `warn` | `#F97316` | audit-pending |
| `text-1` | `#F8FAFC` | primary text |
| `text-2` | `#CBD5E1` | secondary text |
| `text-3` | `#64748B` | muted/labels |

**Typography:** Geist Sans (Next.js default, similar to IBM Plex feel) for UI, **JetBrains Mono** for amounts/addresses/encrypted-data ciphertext displays. H1/H2 use tight tracking, tabular nums on monetary values.

**Landing pattern:** Hero + Encrypted-flow demo mockup + 3-role feature breakdown + Compliance comparison + Final CTA

**Anti-patterns to enforce:**
- No emoji icons → use `lucide-react`
- All interactive surfaces get `cursor-pointer` + color-only hover (no transform layout-shift)
- Min 4.5:1 contrast for body text on glass cards
- Floating navbar with `top-4 left-4 right-4` spacing

### Testing Strategy
- 5/5 unit tests pass on FHEVM mock (deploy, fund, accrue, audit-block, audit-unlock)
- Manual Sepolia smoke test after deploy
