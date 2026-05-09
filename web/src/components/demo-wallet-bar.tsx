"use client";

import { useEffect, useState } from "react";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import {
  Building2,
  Wallet,
  FileSearch,
  ChevronDown,
  CheckCircle2,
  Sparkles,
  X,
} from "lucide-react";
import {
  DEMO_WALLETS_AVAILABLE,
  DEMO_ROLE_ADDRESSES,
} from "@/lib/wagmi";
import {
  DEMO_ROLE_LABELS,
  DEMO_ROLE_DESCRIPTIONS,
  type DemoRole,
} from "@/lib/demo-wallet";
import { copyToClipboard, shortAddr } from "@/lib/utils";

const ROLE_ICONS: Record<DemoRole, React.ReactNode> = {
  employer: <Building2 className="size-3.5" />,
  employee: <Wallet className="size-3.5" />,
  auditor: <FileSearch className="size-3.5" />,
};

const ROLES: DemoRole[] = ["employer", "employee", "auditor"];

/**
 * Floating role switcher that appears in the bottom-right corner whenever
 * `NEXT_PUBLIC_DEMO_PK_*` env vars are set. Each row is a one-click swap
 * to that role's wallet — no wallet popup, no MetaMask, no signature flow.
 *
 * Hidden entirely in production / when no demo keys are configured.
 */
export function DemoWalletBar() {
  const [open, setOpen] = useState(false);
  // Wagmi `ssr: true` returns empty values during SSR, then populates on
  // the client. Gating with `mounted` keeps server + first hydration HTML
  // identical (otherwise React panics about address/connector mismatches).
  const [mounted, setMounted] = useState(false);
  const { address, connector } = useAccount();
  const { connectAsync, connectors, isPending } = useConnect();
  const { disconnectAsync } = useDisconnect();

  useEffect(() => {
    setMounted(true);
    // Recording flows expect the bar to be visible, so we deliberately do
    // NOT honour any previous "hide" preference — nuking the legacy key.
    try {
      sessionStorage.removeItem("shadowpay-demo-bar-dismissed");
    } catch {
      /* ignore */
    }
  }, []);

  if (!mounted) return null;
  if (!DEMO_WALLETS_AVAILABLE) return null;

  const demoConnectors = connectors.filter(
    (c) => typeof c?.id === "string" && c.id.startsWith("shadowpay-demo-"),
  );
  if (demoConnectors.length === 0) return null;

  const activeRole = ROLES.find(
    (r) =>
      connector?.id === `shadowpay-demo-${r}` ||
      address?.toLowerCase() === DEMO_ROLE_ADDRESSES[r]?.toLowerCase(),
  );

  async function pick(role: DemoRole) {
    if (activeRole === role) {
      setOpen(false);
      return;
    }
    const c = connectors.find((x) => x.id === `shadowpay-demo-${role}`);
    if (!c) return;
    setOpen(false);
    try {
      // Sequence: disconnect → settle → connect. Using the async variants
      // (and awaiting them) is the only reliable way to dodge the race where
      // wagmi sees `connect` arrive before its previous `disconnect` is
      // committed and silently leaves the user disconnected.
      if (address) {
        await disconnectAsync();
      }
      await connectAsync({ connector: c });
    } catch (err) {
      console.warn("Failed to switch demo role", err);
    }
  }

  return (
    <div className="fixed z-30 bottom-4 right-4 max-w-[320px] flex flex-col items-end gap-2 print:hidden">
      {open && (
        <div className="card !p-0 w-[320px] overflow-hidden shadow-[var(--shadow-md)] animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div className="px-3.5 py-3 border-b border-[var(--border)] flex items-center gap-2">
            <Sparkles className="size-4 text-[var(--accent-deep)]" />
            <div className="flex-1">
              <div className="text-[13px] font-semibold leading-tight">Built-in demo wallets</div>
              <div className="text-[11px] text-[var(--text-3)] leading-tight">
                Real Sepolia signatures · no MetaMask popup
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer"
              aria-label="Collapse"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="p-1.5 space-y-0.5">
            {ROLES.map((role) => {
              const c = connectors.find((x) => x.id === `shadowpay-demo-${role}`);
              if (!c) return null;
              const addr = DEMO_ROLE_ADDRESSES[role];
              const isActive = activeRole === role;
              return (
                <button
                  key={role}
                  onClick={() => pick(role)}
                  disabled={isPending}
                  className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-[10px] text-left cursor-pointer transition-colors disabled:opacity-60 ${
                    isActive
                      ? "bg-[var(--surface-3)] shadow-[var(--shadow-sm)]"
                      : "hover:bg-[var(--surface-2)]"
                  }`}
                >
                  <span
                    className={`mt-0.5 size-7 rounded-[8px] flex items-center justify-center shrink-0 ${
                      isActive
                        ? "bg-[color-mix(in_srgb,var(--accent)_25%,transparent)] text-[var(--accent-deep)]"
                        : "bg-[var(--surface-2)] text-[var(--text-2)]"
                    }`}
                  >
                    {ROLE_ICONS[role]}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold flex items-center gap-1.5">
                      {DEMO_ROLE_LABELS[role]}
                      {isActive && (
                        <CheckCircle2 className="size-3.5 text-[var(--success)]" />
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-3)] leading-snug line-clamp-2">
                      {DEMO_ROLE_DESCRIPTIONS[role]}
                    </div>
                    {addr && (
                      <span
                        role="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.stopPropagation();
                          copyToClipboard(addr);
                        }}
                        className="mt-0.5 text-[10px] font-mono text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer block"
                        title="Copy address"
                      >
                        {shortAddr(addr, 4)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="px-3.5 py-2 border-t border-[var(--border)] bg-[var(--surface)] text-[10px] text-[var(--text-3)] flex items-center justify-center">
            <span>Test keys only · Sepolia testnet</span>
          </div>
        </div>
      )}
      <button
        onClick={() => setOpen((v) => !v)}
        className="card cursor-pointer flex items-center gap-2 px-3 py-2 hover:shadow-[var(--shadow-md)] transition-shadow"
        title="Switch demo wallet"
      >
        <Sparkles className="size-3.5 text-[var(--accent-deep)]" />
        <span className="text-[12px] font-medium">
          {activeRole ? `Demo · ${DEMO_ROLE_LABELS[activeRole]}` : "Built-in demo wallets"}
        </span>
        <ChevronDown
          className={`size-3.5 text-[var(--text-3)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
    </div>
  );
}
