"use client";

import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { sepolia } from "wagmi/chains";
import { fallback, http } from "wagmi";

const PROJECT_ID = process.env.NEXT_PUBLIC_WC_PROJECT_ID || "shadowpay-demo";
const PRIMARY_RPC =
  process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL ||
  "https://ethereum-sepolia-rpc.publicnode.com";

// Fallback RPCs keep the dApp responsive when publicnode is slow or
// rate-limits the dev session. They're all free public endpoints — feel
// free to drop in your own dedicated provider via NEXT_PUBLIC_SEPOLIA_RPC_URL.
const FALLBACK_RPCS = [
  PRIMARY_RPC,
  "https://1rpc.io/sepolia",
  "https://sepolia.gateway.tenderly.co",
  "https://eth-sepolia.public.blastapi.io",
  "https://endpoints.omniatech.io/v1/eth/sepolia/public",
];

export const wagmiConfig = getDefaultConfig({
  appName: "ShadowPay",
  appDescription: "Confidential salary streaming on Zama FHEVM",
  projectId: PROJECT_ID,
  chains: [sepolia],
  transports: {
    [sepolia.id]: fallback(
      Array.from(new Set(FALLBACK_RPCS)).map((url) =>
        http(url, { timeout: 20_000, retryCount: 2 }),
      ),
      { rank: false },
    ),
  },
  ssr: true,
});
