import type { NextConfig } from "next";

/**
 * Next.js 16 configuration tuned for the Zama FHE relayer SDK.
 *
 * - The relayer SDK ships WASM and pulls in `pino-pretty` (only used by
 *   walletconnect's logger). Marking these external prevents server-side
 *   build warnings.
 * - We also disable the Edge runtime for any route that uses the SDK so it
 *   stays in the Node/Browser environment where WASM is supported.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Don't bundle the FHE relayer SDK on the server — it's browser-only
  // (uses WASM + IndexedDB). This is the Next 15+ stable name for what
  // used to be `experimental.serverComponentsExternalPackages`.
  serverExternalPackages: ["@zama-fhe/relayer-sdk"],
  // Empty turbopack {} signals "we accept Turbopack, no custom rules".
  // Required since Next 16 enables Turbopack by default and refuses to
  // build when a `webpack` key is present without an explicit opt-out.
  // We pin the workspace root to /web/ explicitly because the repo root
  // also has a package.json + package-lock.json (for repo-level tooling
  // like the Playwright walkthrough recorder); without this pin Turbopack
  // would walk upward and try to resolve `tailwindcss` from the repo
  // root's node_modules (which doesn't exist), crashing on first request.
  turbopack: {
    root: __dirname,
  },
  // Allow dev tooling (headless Chrome, screenshot scripts, the cursor browser)
  // to load /_next/* and /__nextjs_font/* from common loopback hosts. Without
  // these, Next 16 blocks the HMR socket + Geist font on cross-origin loads
  // and Framer Motion never animates from its initial `opacity: 0` state.
  allowedDevOrigins: [
    "127.0.0.1",
    "localhost",
    "127.0.0.1:4013",
    "localhost:4013",
  ],
  // Hide the Next.js dev-mode badge entirely so it never bleeds into the
  // walkthrough recording. We still get full HMR — only the floating
  // bottom-right pill is suppressed.
  devIndicators: false,
};

export default nextConfig;
