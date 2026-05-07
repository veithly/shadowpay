"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { Wallet } from "lucide-react";

export function ConnectPrompt({ message = "Connect your wallet to continue." }: { message?: string }) {
  return (
    <div className="card px-6 py-12 flex flex-col items-center text-center gap-4 max-w-lg mx-auto">
      <div className="size-12 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-[var(--primary)]">
        <Wallet className="size-5" />
      </div>
      <div className="text-[15px] font-medium">{message}</div>
      <div className="text-[13px] text-[var(--text-3)] max-w-sm">
        ShadowPay needs Sepolia testnet access. We never see your private key — every signature stays in your wallet.
      </div>
      <ConnectButton />
    </div>
  );
}
