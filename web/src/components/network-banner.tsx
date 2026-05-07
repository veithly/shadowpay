"use client";

import { useAccount, useChainId, useSwitchChain } from "wagmi";
import { sepolia } from "wagmi/chains";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { friendlyError } from "@/lib/utils";

/**
 * Slim alert that only renders when the user is connected on the wrong chain.
 * Single click to switch — no jargon, no manual chain-id entry.
 */
export function NetworkBanner() {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync, isPending } = useSwitchChain();

  if (!isConnected || chainId === sepolia.id) return null;

  async function go() {
    try {
      await switchChainAsync({ chainId: sepolia.id });
      toast.success("Switched to Sepolia testnet");
    } catch (e) {
      toast.error("Could not switch network", { description: friendlyError(e) });
    }
  }

  return (
    <div className="mb-4 flex items-center gap-3 p-3.5 rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,var(--surface))]">
      <span className="size-9 rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] flex items-center justify-center text-[var(--danger)]">
        <AlertTriangle className="size-4" />
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium text-[var(--text-1)]">
          Wrong network — ShadowPay only runs on Sepolia testnet.
        </div>
        <div className="text-[12px] text-[var(--text-2)]">
          One click switches your wallet without losing your tabs or balances.
        </div>
      </div>
      <button
        type="button"
        onClick={go}
        disabled={isPending}
        className="btn btn-primary text-[13px] px-3 py-1.5 rounded-[8px] disabled:opacity-60"
      >
        {isPending ? "Switching…" : "Switch to Sepolia"}
        <ChevronRight className="size-3.5" />
      </button>
    </div>
  );
}
