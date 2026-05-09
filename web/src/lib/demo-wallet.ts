"use client";

/**
 * ShadowPay built-in demo wallet.
 *
 * Wraps a hard-coded test private key as a real EIP-1193 provider so the
 * dApp can connect, sign, and send transactions on Sepolia *without* a
 * MetaMask popup. Powers the one-click role switcher used during demo
 * recordings — every action is still a real on-chain transaction, only
 * the wallet UX is replaced.
 *
 * Loaded only when `NEXT_PUBLIC_DEMO_PK_*` env vars are set. In production
 * (no env vars) this module exports zero connectors and the bundle is a
 * few hundred bytes of dead code.
 */

import {
  type Address,
  type Hex,
  createWalletClient,
  fromHex,
  http,
  publicActions,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { injected } from "wagmi/connectors";

export type DemoRole = "employer" | "employee" | "auditor";

export const DEMO_ROLE_LABELS: Record<DemoRole, string> = {
  employer: "Employer",
  employee: "Employee",
  auditor: "Auditor",
};

export const DEMO_ROLE_DESCRIPTIONS: Record<DemoRole, string> = {
  employer: "Create the company, fund the vault, stream encrypted salaries.",
  employee: "Watch the encrypted accrual grow, claim it as real USDT.",
  auditor: "Unlock closed periods and decrypt aggregate totals.",
};

const SEPOLIA_HEX = `0x${sepolia.id.toString(16)}` as const;

function parseHexOrBig(v: Hex | bigint | undefined): bigint | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === "bigint") return v;
  return fromHex(v as Hex, "bigint");
}

/**
 * Build a minimal EIP-1193 provider that signs with `privateKey` and
 * forwards everything else to `rpcUrl` over HTTP JSON-RPC.
 */
function makeDemoProvider(privateKey: Hex, rpcUrl: string) {
  const account = privateKeyToAccount(privateKey);
  const wallet = createWalletClient({
    account,
    chain: sepolia,
    transport: http(rpcUrl),
  }).extend(publicActions);

  const listeners: Record<string, Set<(...args: any[]) => void>> = {};
  const emit = (event: string, ...args: any[]) =>
    listeners[event]?.forEach((l) => l(...args));

  // Forward any non-signing JSON-RPC call to the underlying public node.
  const rpc = async (method: string, params: any[] = []) => {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
    });
    const json = await res.json();
    if (json.error) throw new Error(json.error.message ?? `RPC error: ${method}`);
    return json.result;
  };

  return {
    isShadowPayDemo: true,
    isMetaMask: false, // critical: lets wagmi's `injected` ignore the global
    chainId: SEPOLIA_HEX,

    request: async ({
      method,
      params,
    }: {
      method: string;
      params?: any[];
    }) => {
      const p = (params ?? []) as any[];

      switch (method) {
        case "eth_accounts":
        case "eth_requestAccounts":
          return [account.address];

        case "eth_chainId":
          return SEPOLIA_HEX;

        case "net_version":
          return String(sepolia.id);

        // Recording demo lives entirely on Sepolia. Silently no-op on
        // chain switch attempts so RainbowKit / Reown stay happy.
        case "wallet_switchEthereumChain":
        case "wallet_addEthereumChain":
          return null;

        case "wallet_revokePermissions":
          return null;

        case "wallet_requestPermissions":
          return [{ parentCapability: "eth_accounts", caveats: [] }];

        case "eth_sendTransaction": {
          const tx = p[0] as {
            to?: Address;
            data?: Hex;
            value?: Hex | bigint;
            gas?: Hex | bigint;
            from?: Address;
          };
          return await wallet.sendTransaction({
            account,
            chain: sepolia,
            to: tx.to as Address | undefined,
            data: tx.data,
            value: parseHexOrBig(tx.value),
            gas: parseHexOrBig(tx.gas),
          });
        }

        case "personal_sign": {
          // [message, address] per spec — but some libs reverse it.
          const looksLikeAddr = (s: any) =>
            typeof s === "string" && /^0x[0-9a-fA-F]{40}$/.test(s);
          const message = looksLikeAddr(p[0]) ? (p[1] as Hex) : (p[0] as Hex);
          return await wallet.signMessage({ account, message: { raw: message } });
        }

        case "eth_sign": {
          // [address, message]
          return await wallet.signMessage({
            account,
            message: { raw: p[1] as Hex },
          });
        }

        case "eth_signTypedData":
        case "eth_signTypedData_v3":
        case "eth_signTypedData_v4": {
          const td = typeof p[1] === "string" ? JSON.parse(p[1]) : p[1];
          return await wallet.signTypedData({
            account,
            domain: td.domain,
            types: td.types,
            primaryType: td.primaryType,
            message: td.message,
          });
        }

        default:
          return await rpc(method, p);
      }
    },

    on(event: string, listener: (...args: any[]) => void) {
      (listeners[event] ??= new Set()).add(listener);
      return this;
    },
    removeListener(event: string, listener: (...args: any[]) => void) {
      listeners[event]?.delete(listener);
      return this;
    },
    // Some libraries call .removeAllListeners instead.
    removeAllListeners(event?: string) {
      if (event) listeners[event]?.clear();
      else Object.keys(listeners).forEach((k) => listeners[k].clear());
      return this;
    },

    // Imperative emit — useful when we change the active demo role.
    _emit: emit,
    _address: account.address,
  };
}

export type DemoConnectorMeta = {
  role: DemoRole;
  address: Address;
};

const ICON_DATA_URLS: Record<DemoRole, string> = {
  // Tiny inline SVGs so the wagmi/RainbowKit modal renders something nice.
  employer:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%23E8A317'/><path fill='%233A2818' d='M9 9h14v14H9zM12 12h8v2h-8zm0 4h8v2h-8zm0 4h5v2h-5z'/></svg>`,
    ),
  employee:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%233A2818'/><path fill='%23F5EFE0' d='M16 9a4 4 0 0 1 4 4 4 4 0 0 1-4 4 4 4 0 0 1-4-4 4 4 0 0 1 4-4Zm0 9c4 0 8 2 8 5v1H8v-1c0-3 4-5 8-5Z'/></svg>`,
    ),
  auditor:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%236E4FB8'/><path fill='%23F5EFE0' d='M14 9a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm6 8 4 4-2 2-4-4z'/></svg>`,
    ),
};

/**
 * Build a wagmi `injected` connector backed by a demo private key. Returns
 * `null` if the supplied PK is empty / malformed so wagmi config can drop it.
 */
export function makeDemoConnector(args: {
  role: DemoRole;
  privateKey: Hex | undefined;
  rpcUrl: string;
}) {
  const { role, privateKey, rpcUrl } = args;
  if (!privateKey || !/^0x[0-9a-fA-F]{64}$/.test(privateKey)) return null;

  const account = privateKeyToAccount(privateKey);
  const provider = makeDemoProvider(privateKey, rpcUrl);

  return injected({
    target: () => ({
      id: `shadowpay-demo-${role}`,
      name: `ShadowPay · ${DEMO_ROLE_LABELS[role]} (demo)`,
      provider: provider as any,
      icon: ICON_DATA_URLS[role],
    }),
    shimDisconnect: true,
  });
}

/**
 * Read all three role addresses from env (if their PKs are set). The address
 * map is *public* by design so consoles can pre-fill counterparties without
 * asking the user to paste hex.
 *
 * Note: each `process.env.NEXT_PUBLIC_*` access has to be a *literal* so
 * Next.js can statically inline it into the client bundle. Looping over
 * keys defeats that — we spell each one out explicitly.
 */
export function readDemoRoleMap(): Partial<Record<DemoRole, Address>> {
  const map: Partial<Record<DemoRole, Address>> = {};
  const employer = process.env.NEXT_PUBLIC_DEMO_PK_EMPLOYER;
  const employee = process.env.NEXT_PUBLIC_DEMO_PK_EMPLOYEE;
  const auditor = process.env.NEXT_PUBLIC_DEMO_PK_AUDITOR;
  if (employer && /^0x[0-9a-fA-F]{64}$/.test(employer)) {
    map.employer = privateKeyToAccount(employer as Hex).address;
  }
  if (employee && /^0x[0-9a-fA-F]{64}$/.test(employee)) {
    map.employee = privateKeyToAccount(employee as Hex).address;
  }
  if (auditor && /^0x[0-9a-fA-F]{64}$/.test(auditor)) {
    map.auditor = privateKeyToAccount(auditor as Hex).address;
  }
  return map;
}
