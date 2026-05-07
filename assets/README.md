# ShadowPay — Submission assets

All marketing / submission artifacts live here. They are referenced from the
project README and from the demo script. Drop new captures into `screenshots/`
and re-run the dev server (`cd web && npm run dev`) to update.

| File | Dimensions | Where to use |
|------|-----------:|--------------|
| `poster-1920x1080.png` | 1920×1080 | GitHub README hero, OpenBuild submission cover, slide deck cover |
| `og-card.png` | 1200×630 | Twitter / OpenGraph share card, blog post header |
| `tile.png` | 1024×1024 | Twitter post, OpenBuild gallery tile, App Store-style icon |
| `logo.svg` | 64×64 (vector) | Favicon, in-product avatar, OpenBuild profile picture |
| `logo-wordmark.svg` | 360×80 (vector) | Slide footer, README inline header, signature block |
| `screenshots/01-hero.png` | viewport | Landing hero — "Encrypted salary streams. Auditors still satisfied." |
| `screenshots/02-cipher-mockup.png` | viewport | Three FHE handle cards (rate, aggregate, auditor time-lock) |
| `screenshots/03-roles.png` | viewport | Three-role ciphertext lifecycle |
| `screenshots/04-features.png` | viewport | Feature grid (ZK input proofs, real USDT, multi-tenant) |
| `screenshots/05-final-cta.png` | viewport | Final CTA with deployed Sepolia contract address |
| `screenshots/06-employer-connect.png` | viewport | Employer Console wallet-connect prompt |
| `screenshots/07-auditor-connect.png` | viewport | Auditor View wallet-connect prompt |

## Brand colors

```
--bg            #0F172A   (deep navy)
--surface       #0B1220   (card background)
--surface-2     #111A2E   (input wells)
--border        #1F2A44
--primary       #F59E0B   (amber)   ← main CTA, hover, focus rings
--accent        #8B5CF6   (violet)  ← secondary CTA, gradient stops
--text-1        #F8FAFC   (snow)
--text-2        #94A3B8   (slate-400)
gradient        amber → gold (#FBBF24) → violet
mono font       JetBrains Mono / Geist Mono
sans font       Geist Sans
```

The gradient on the wordmark and "Auditors still satisfied." headline is the
single visual signature — keep it consistent across slides, social posts and
the live UI.

## Captures

Screenshots are taken from the running dev server at `http://localhost:4014`.
They were captured at the Cursor browser viewport (~1024px wide) and are
intentionally narrow because the OpenBuild submission gallery and the GitHub
mobile preview both render full-width markdown images. For wider desktop
captures, run a Playwright session at `1920×1080` (see
`web/scripts/screenshots.mjs` — TODO).
