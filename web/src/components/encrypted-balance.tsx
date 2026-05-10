"use client";

import { Eye, EyeOff, Lock, AlertCircle } from "lucide-react";
import { useState } from "react";
import { useAccount, useSignTypedData } from "wagmi";
import { toast } from "sonner";
import type { Address } from "viem";
import { userDecryptHandles } from "@/lib/zama";
import { ADDRESSES, USDT_DECIMALS } from "@/lib/contracts";
import { formatUSDT, friendlyError, isTransientRelayerError } from "@/lib/utils";
import { Button, EncryptedValue } from "@/components/ui";

type Props = {
  handle: `0x${string}`;
  /**
   * What kind of value the cleartext represents — used purely for display.
   * "usdt" → formatted with 6 decimals; "rate-sec" → also as USDT/year.
   * "raw"  → printed as a bare bigint.
   */
  format?: "usdt" | "rate-sec" | "raw";
  /** Override the default vault contract address. */
  contractAddress?: Address;
  /** Compact view — no border, just the chip. */
  inline?: boolean;
};

const ZERO_HANDLE = "0x0000000000000000000000000000000000000000000000000000000000000000";

export function EncryptedBalance({ handle, format = "usdt", contractAddress, inline }: Props) {
  const { address } = useAccount();
  const { signTypedDataAsync } = useSignTypedData();
  const [cleartext, setCleartext] = useState<bigint | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const isUninitialized = !handle || handle === ZERO_HANDLE;
  const target = contractAddress ?? (ADDRESSES.sepolia.PayrollVault as Address);

  async function attemptDecrypt(): Promise<bigint> {
    const out = await userDecryptHandles({
      handles: [{ handle, contractAddress: target }],
      signTypedDataAsync,
      signerAddress: address!,
    });
    const value = out[handle as string];
    if (typeof value === "bigint") return value;
    if (typeof value === "string") return BigInt(value);
    if (typeof value === "boolean") return value ? 1n : 0n;
    throw new Error("unexpected cleartext type");
  }

  async function decrypt() {
    if (!address || !handle) return;
    setBusy(true);
    setErr(null);
    try {
      // Up to 4 attempts with backoff. Zama's relayer/KMS occasionally
      // needs a moment after a fresh on-chain mutation (ACL grant just
      // landed, KMS hasn't caught up). Permanent failures (e.g. you're
      // not on the ACL) bail on the first try because the predicate
      // returns false. The user never sees the retry — we just unblur.
      const delays = [1200, 2500, 4500];
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 1 + delays.length; attempt++) {
        try {
          const result = await attemptDecrypt();
          setCleartext(result);
          return;
        } catch (e) {
          lastErr = e;
          if (!isTransientRelayerError(e) || attempt >= delays.length) break;
          await new Promise((r) => setTimeout(r, delays[attempt]));
        }
      }
      throw lastErr ?? new Error("decrypt failed");
    } catch (e) {
      const msg = friendlyError(e);
      setErr(msg);
      // Non-alarming toast — Zama's relayer is best-effort; clicking Reveal
      // again almost always works once the KMS catches up. No red banner.
      toast("Decryption pending", { description: "Zama relayer is busy. Tap Reveal again in a moment." });
    } finally {
      setBusy(false);
    }
  }

  if (isUninitialized) {
    return (
      <div className="flex items-center gap-2 text-[var(--text-3)] text-[13px]">
        <Lock className="size-3.5" /> not set yet
      </div>
    );
  }

  if (cleartext !== null) {
    const text =
      format === "usdt"
        ? `${formatUSDT(cleartext, USDT_DECIMALS, 2)} USDT`
        : format === "rate-sec"
        ? `${formatUSDT(cleartext * 31_536_000n, USDT_DECIMALS, 2)} USDT/yr`
        : cleartext.toString();
    return (
      <div className={`flex items-center gap-2 ${inline ? "" : ""}`}>
        <span className="font-mono text-[15px] font-semibold text-[var(--text-1)]">{text}</span>
        <button
          onClick={() => setCleartext(null)}
          title="Hide again"
          className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer transition-colors"
        >
          <EyeOff className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <EncryptedValue className="!font-mono">encrypted</EncryptedValue>
      <Button
        variant="ghost"
        size="sm"
        onClick={decrypt}
        loading={busy}
        iconLeft={!busy ? <Eye className="size-3.5" /> : undefined}
        title="Reveal this value with a single wallet signature"
      >
        Reveal
      </Button>
      {err && (
        <span
          title={err}
          className="text-[12px] text-[var(--text-3)] flex items-center gap-1 max-w-[260px]"
        >
          <AlertCircle className="size-3 shrink-0" />
          <span className="truncate">Tap Reveal to retry</span>
        </span>
      )}
    </div>
  );
}
