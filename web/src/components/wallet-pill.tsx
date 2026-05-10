"use client";

import { useMemo } from "react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useReadContract } from "wagmi";
import { parseAbi, type Address, formatUnits } from "viem";
import { ADDRESSES } from "@/lib/contracts";

const USDT = ADDRESSES.sepolia.MockUSDT as Address;
const ERC20_ABI = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function decimals() view returns (uint8)",
]);

function fmtUsdt(raw: bigint, decimals = 6): string {
  const n = Number(formatUnits(raw, decimals));
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + "M";
  if (n >= 10_000) return Math.round(n).toLocaleString();
  if (n >= 1_000) return n.toLocaleString(undefined, { maximumFractionDigits: 1 });
  if (n >= 1) return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return n.toFixed(2);
}

export function WalletPill() {
  return (
    <ConnectButton.Custom>
      {({ account, chain, openAccountModal, openChainModal, openConnectModal, mounted }) => {
        const ready = mounted;
        const connected = ready && account && chain;

        return (
          <div
            aria-hidden={!ready}
            style={{
              opacity: ready ? 1 : 0,
              pointerEvents: ready ? "auto" : "none",
              userSelect: ready ? "auto" : "none",
            }}
          >
            {(() => {
              if (!connected) {
                return (
                  <button
                    onClick={openConnectModal}
                    type="button"
                    className="cursor-pointer h-9 px-3.5 rounded-full bg-[var(--accent)] text-[var(--text-on-accent)] text-[13px] font-semibold hover:brightness-105 transition-[filter] shadow-[var(--shadow-sm)]"
                  >
                    Connect wallet
                  </button>
                );
              }

              if (chain.unsupported) {
                return (
                  <button
                    onClick={openChainModal}
                    type="button"
                    className="cursor-pointer h-9 px-3.5 rounded-full bg-red-500 text-white text-[13px] font-semibold"
                  >
                    Wrong network
                  </button>
                );
              }

              return (
                <ConnectedPill
                  address={account.address as Address}
                  display={account.displayName}
                  onOpen={openAccountModal}
                />
              );
            })()}
          </div>
        );
      }}
    </ConnectButton.Custom>
  );
}

function ConnectedPill({
  address,
  display,
  onOpen,
}: {
  address: Address;
  display: string;
  onOpen: () => void;
}) {
  // USDT balance — refetch every 6s so the pill stays fresh through fund/claim flows
  const balance = useReadContract({
    address: USDT,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: [address],
    query: { refetchInterval: 6000 },
  });
  const decimals = useReadContract({
    address: USDT,
    abi: ERC20_ABI,
    functionName: "decimals",
    query: { staleTime: Infinity },
  });

  const label = useMemo(() => {
    if (balance.data === undefined || decimals.data === undefined) return "— USDT";
    return `${fmtUsdt(balance.data as bigint, Number(decimals.data))} USDT`;
  }, [balance.data, decimals.data]);

  return (
    <button
      type="button"
      onClick={onOpen}
      title="Open wallet menu"
      className="cursor-pointer flex items-center gap-2 h-9 pl-3 pr-3 rounded-full bg-[var(--surface-2)] hover:bg-[var(--surface-3)] border border-[var(--border)] text-[13px] font-medium text-[var(--text-1)] transition-colors shadow-[var(--shadow-xs)]"
    >
      <span className="font-semibold tabular-nums">{label}</span>
      <span className="text-[var(--text-2)]">·</span>
      <span className="text-[var(--text-2)]">{display}</span>
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="text-[var(--text-2)]">
        <path
          d="M3 4.5L6 7.5L9 4.5"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
