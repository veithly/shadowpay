"use client";

import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import {
  injectedWallet,
  metaMaskWallet,
  rainbowWallet,
  walletConnectWallet,
  coinbaseWallet,
} from "@rainbow-me/rainbowkit/wallets";
import { sepolia } from "wagmi/chains";
import { createConfig, fallback, http } from "wagmi";
import type { Address, Hex } from "viem";
import { makeDemoConnector, readDemoRoleMap, type DemoRole } from "./demo-wallet";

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

// ── Demo wallet env wiring ───────────────────────────────────────────────
//
// When NEXT_PUBLIC_DEMO_PK_* env vars are present we register a custom
// "ShadowPay · {Role} (demo)" injected connector per role. Recording flows
// then get a one-click role-switch with no MetaMask popup. Without those
// env vars, this slice of code is dead and we ship zero extra connectors.

const DEMO_PK: Record<DemoRole, Hex | undefined> = {
  employer: process.env.NEXT_PUBLIC_DEMO_PK_EMPLOYER as Hex | undefined,
  employee: process.env.NEXT_PUBLIC_DEMO_PK_EMPLOYEE as Hex | undefined,
  auditor: process.env.NEXT_PUBLIC_DEMO_PK_AUDITOR as Hex | undefined,
};

const demoConnectorFns = (["employer", "employee", "auditor"] as DemoRole[])
  .map((role) =>
    makeDemoConnector({ role, privateKey: DEMO_PK[role], rpcUrl: PRIMARY_RPC }),
  )
  .filter((c): c is NonNullable<ReturnType<typeof makeDemoConnector>> => !!c);

export const DEMO_WALLETS_AVAILABLE = demoConnectorFns.length > 0;
export const DEMO_ROLE_ADDRESSES: Partial<Record<DemoRole, Address>> = readDemoRoleMap();

// RainbowKit's modal wallets — same set that getDefaultConfig() ships.
const rkConnectorFns = connectorsForWallets(
  [
    {
      groupName: "Wallets",
      wallets: [
        metaMaskWallet,
        rainbowWallet,
        walletConnectWallet,
        coinbaseWallet,
        injectedWallet,
      ],
    },
  ],
  {
    appName: "ShadowPay",
    appDescription: "Confidential salary streaming on Zama FHEVM",
    projectId: PROJECT_ID,
  },
);

export const wagmiConfig = createConfig({
  chains: [sepolia],
  // Demo connectors first so they show at the top of the modal AND can be
  // grabbed by id from the floating role-switcher.
  connectors: [...demoConnectorFns, ...rkConnectorFns],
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
