"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { Wallet, ShieldCheck, Sparkles } from "lucide-react";

export function ConnectPrompt({ message = "Connect your wallet to continue." }: { message?: string }) {
  return (
    <div className="card px-6 py-10 flex flex-col items-center text-center gap-4 max-w-lg mx-auto">
      <div className="size-12 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)]">
        <Wallet className="size-5" />
      </div>
      <div className="text-[15px] font-medium">{message}</div>
      <div className="text-[13px] text-[var(--text-3)] max-w-sm leading-relaxed">
        ShadowPay runs on Sepolia testnet — no real funds at risk. Your private key never leaves your wallet,
        and every signature is locally signed.
      </div>
      <ConnectButton />
      <div className="flex items-center justify-center gap-4 text-[11px] text-[var(--text-3)] mt-1">
        <span className="inline-flex items-center gap-1"><ShieldCheck className="size-3" /> Read-only until you sign</span>
        <span className="inline-flex items-center gap-1"><Sparkles className="size-3" /> Free Sepolia faucet inside</span>
      </div>
    </div>
  );
}
