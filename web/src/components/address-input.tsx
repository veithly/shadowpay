"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { Check, X, User, Clipboard } from "lucide-react";
import { cn, isAddress } from "@/lib/utils";

/**
 * Web2-grade EVM address input.
 *
 * - Validates as you type → green ✓ / red ✗ on the right edge
 * - "Use my wallet" shortcut to fill the connected address
 * - "Paste" affordance reads navigator.clipboard if available
 * - Auto-trims whitespace and lower-cases when the user blurs
 */
export function AddressInput({
  id,
  value,
  onChange,
  placeholder = "0x… or paste a wallet address",
  className,
  allowSelf = true,
  selfLabel = "Use my wallet",
  excludeSelf = false,
  disabled,
  autoFocus,
}: {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
  allowSelf?: boolean;
  selfLabel?: string;
  /** When true, the "Use my wallet" shortcut is hidden (e.g. employee field) */
  excludeSelf?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const { address: my } = useAccount();
  const [pasteSupported, setPasteSupported] = useState(false);

  useEffect(() => {
    if (typeof navigator !== "undefined" && (navigator as any).clipboard?.readText) {
      setPasteSupported(true);
    }
  }, []);

  const trimmed = value.trim();
  const valid = isAddress(trimmed);
  const showState = trimmed.length > 0;
  const isSelf = my && trimmed.toLowerCase() === my.toLowerCase();

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="relative">
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={(e) => onChange(e.target.value.trim())}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          className={cn(
            "input font-mono pr-10 transition-colors",
            showState && (valid ? "border-[var(--success)]/50" : "border-[var(--danger)]/50"),
          )}
        />
        {showState && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-3)]">
            {valid ? (
              <span className="size-5 rounded-full bg-[color-mix(in_srgb,var(--success)_18%,transparent)] flex items-center justify-center text-[var(--success)]">
                <Check className="size-3.5" strokeWidth={3} />
              </span>
            ) : (
              <span className="size-5 rounded-full bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] flex items-center justify-center text-[var(--danger)]">
                <X className="size-3.5" strokeWidth={3} />
              </span>
            )}
          </div>
        )}
      </div>
      <div className="flex items-center gap-3 text-[12px] text-[var(--text-3)] flex-wrap">
        {allowSelf && my && !excludeSelf && !isSelf && (
          <button
            type="button"
            onClick={() => onChange(my)}
            className="inline-flex items-center gap-1 hover:text-[var(--primary-deep)] transition-colors cursor-pointer"
          >
            <User className="size-3" /> {selfLabel}
          </button>
        )}
        {pasteSupported && !trimmed && (
          <button
            type="button"
            onClick={async () => {
              try {
                const t = await (navigator as any).clipboard.readText();
                if (t) onChange(t.trim());
              } catch {
                /* user blocked clipboard read */
              }
            }}
            className="inline-flex items-center gap-1 hover:text-[var(--primary-deep)] transition-colors cursor-pointer"
          >
            <Clipboard className="size-3" /> Paste
          </button>
        )}
        {showState && !valid && (
          <span className="text-[var(--danger)]">Not a valid 42-character 0x address.</span>
        )}
        {isSelf && (
          <span className="text-[var(--success)]">✓ This is your connected wallet.</span>
        )}
      </div>
    </div>
  );
}
