"use client";

import { Eye, EyeOff, Loader2, Lock, AlertCircle } from "lucide-react";
import { useState } from "react";
import { useAccount, useSignTypedData } from "wagmi";
import { toast } from "sonner";
import type { Address } from "viem";
import { userDecryptHandles } from "@/lib/zama";
import { ADDRESSES, USDT_DECIMALS } from "@/lib/contracts";
import { formatUSDT, shortHex } from "@/lib/utils";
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

  async function decrypt() {
    if (!address || !handle) return;
    setBusy(true);
    setErr(null);
    try {
      const out = await userDecryptHandles({
        handles: [{ handle, contractAddress: target }],
        signTypedDataAsync,
        signerAddress: address,
      });
      const value = out[handle as string];
      if (typeof value === "bigint") setCleartext(value);
      else if (typeof value === "string") setCleartext(BigInt(value));
      else if (typeof value === "boolean") setCleartext(value ? 1n : 0n);
      else throw new Error("unexpected cleartext type");
    } catch (e: any) {
      const msg = e?.shortMessage || e?.message || "Decryption failed.";
      setErr(msg);
      toast.error("Could not decrypt", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  if (isUninitialized) {
    return (
      <div className="flex items-center gap-2 text-[var(--text-3)] text-sm">
        <Lock className="size-3.5" /> uninitialised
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
          title="Hide cleartext"
          className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer transition-colors"
        >
          <EyeOff className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <EncryptedValue className="!font-mono">{shortHex(handle, 6)}</EncryptedValue>
      <Button
        variant="ghost"
        size="sm"
        onClick={decrypt}
        loading={busy}
        iconLeft={!busy ? <Eye className="size-3.5" /> : undefined}
        title="Sign EIP-712 + decrypt locally"
      >
        Decrypt
      </Button>
      {err && (
        <span className="text-[12px] text-[var(--danger)] flex items-center gap-1">
          <AlertCircle className="size-3" /> {err}
        </span>
      )}
    </div>
  );
}
