"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { cn, copyToClipboard, shortAddr } from "@/lib/utils";

/**
 * Compact, click-to-copy address chip with an optional Sepolia explorer link.
 * Renders inline, no border by default — just a hover affordance.
 */
export function CopyableAddress({
  address,
  chars = 4,
  withLink = true,
  className,
  label,
}: {
  address?: string;
  chars?: number;
  withLink?: boolean;
  className?: string;
  /** Optional human label shown before the truncated address. */
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!address) return <span className="text-[var(--text-3)]">—</span>;

  async function copy() {
    const ok = await copyToClipboard(address!);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
      toast.success("Address copied");
    } else {
      toast.error("Could not access clipboard");
    }
  }

  return (
    <span className={cn("inline-flex items-center gap-1.5 font-mono text-[13px]", className)}>
      {label && <span className="text-[var(--text-3)]">{label}</span>}
      <button
        type="button"
        onClick={copy}
        title={`Copy ${address}`}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[var(--surface-2)] cursor-pointer transition-colors text-[var(--text-2)]"
      >
        {shortAddr(address, chars)}
        {copied ? (
          <Check className="size-3 text-[var(--success)]" />
        ) : (
          <Copy className="size-3 text-[var(--text-3)]" />
        )}
      </button>
      {withLink && (
        <a
          href={`https://sepolia.etherscan.io/address/${address}`}
          target="_blank"
          rel="noopener noreferrer"
          title="Open in Sepolia Etherscan"
          className="text-[var(--text-3)] hover:text-[var(--primary-deep)] transition-colors"
        >
          <ExternalLink className="size-3" />
        </a>
      )}
    </span>
  );
}
