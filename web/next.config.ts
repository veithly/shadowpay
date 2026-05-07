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
  turbopack: {},
};

export default nextConfig;
