import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Truncate a 0x address as `0x1234…abcd`. */
export function shortAddr(addr?: string | null, chars = 4) {
  if (!addr) return "";
  if (addr.length <= 2 + chars * 2) return addr;
  return `${addr.slice(0, 2 + chars)}…${addr.slice(-chars)}`;
}

/** Truncate a long ciphertext / hex handle. */
export function shortHex(h?: string | null, chars = 6) {
  if (!h) return "";
  if (h.length <= 2 + chars * 2) return h;
  return `${h.slice(0, 2 + chars)}…${h.slice(-chars)}`;
}

/** Format µUSDT (6-decimals BigInt) → human string. */
export function formatUSDT(microUSDT: bigint, decimals = 6, displayDecimals = 2) {
  const sign = microUSDT < 0n ? "-" : "";
  const abs = microUSDT < 0n ? -microUSDT : microUSDT;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const frac = abs % base;
  const fracStr = frac.toString().padStart(decimals, "0").slice(0, displayDecimals);
  return `${sign}${whole.toLocaleString()}${displayDecimals > 0 ? "." + fracStr : ""}`;
}

export function parseUSDT(value: string, decimals = 6) {
  const trimmed = value.trim();
  if (!trimmed) return 0n;
  const [w, f = ""] = trimmed.split(".");
  const wholePart = BigInt(w || "0") * 10n ** BigInt(decimals);
  const padded = (f + "0".repeat(decimals)).slice(0, decimals);
  return wholePart + BigInt(padded || "0");
}

/** Render a UNIX timestamp (seconds) in local YYYY-MM-DD HH:mm. */
export function fmtTime(ts: number | bigint) {
  const n = typeof ts === "bigint" ? Number(ts) : ts;
  if (!n) return "—";
  const d = new Date(n * 1000);
  const pad = (x: number) => x.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function durationLabel(seconds: number | bigint) {
  const s = typeof seconds === "bigint" ? Number(seconds) : seconds;
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${(s / 3600).toFixed(1)}h`;
  return `${(s / 86400).toFixed(1)}d`;
}

/** Convert annual salary in USDT → µUSDT/sec rate. */
export function annualToRate(annualUSDT: number, decimals = 6) {
  const microPerYear = BigInt(Math.round(annualUSDT * 10 ** decimals));
  const secondsPerYear = 365n * 24n * 60n * 60n;
  return microPerYear / secondsPerYear;
}

export function rateToAnnual(rate: bigint, decimals = 6) {
  const secondsPerYear = 365n * 24n * 60n * 60n;
  const microPerYear = rate * secondsPerYear;
  return Number(microPerYear) / 10 ** decimals;
}

/* ──────────────────────────────────────────────────────────────────
   Web2-grade friendly formatters (relative time, durations, errors)
   ────────────────────────────────────────────────────────────────── */

/** "in 2 days" / "5 minutes ago" / "just now" — intentionally chatty. */
export function relativeTime(ts: number | bigint, nowMs: number = Date.now()) {
  const n = typeof ts === "bigint" ? Number(ts) : ts;
  if (!n) return "—";
  const targetMs = n * 1000;
  const diffSec = Math.round((targetMs - nowMs) / 1000);
  const abs = Math.abs(diffSec);
  const future = diffSec >= 0;

  let value: number;
  let unit: string;
  if (abs < 45) return future ? "in a few seconds" : "just now";
  if (abs < 90) { value = 1; unit = "minute"; }
  else if (abs < 3600) { value = Math.round(abs / 60); unit = "minute"; }
  else if (abs < 86400) { value = Math.round(abs / 3600); unit = "hour"; }
  else if (abs < 86400 * 30) { value = Math.round(abs / 86400); unit = "day"; }
  else if (abs < 86400 * 365) { value = Math.round(abs / (86400 * 30)); unit = "month"; }
  else { value = Math.round(abs / (86400 * 365)); unit = "year"; }

  const plural = value === 1 ? unit : `${unit}s`;
  return future ? `in ${value} ${plural}` : `${value} ${plural} ago`;
}

/** Pretty-print a duration in seconds: "30 days" / "2 weeks" / "open-ended". */
export function humanDuration(seconds: number | bigint) {
  const s = typeof seconds === "bigint" ? Number(seconds) : seconds;
  if (s <= 0) return "instant";
  if (s < 60) return `${s} sec${s === 1 ? "" : "s"}`;
  if (s < 3600) {
    const m = Math.round(s / 60);
    return `${m} min${m === 1 ? "" : "s"}`;
  }
  if (s < 86400) {
    const h = Math.round(s / 3600);
    return `${h} hour${h === 1 ? "" : "s"}`;
  }
  const days = s / 86400;
  if (Math.abs(days - 365) < 1) return "1 year";
  if (Math.abs(days - 30) < 0.5) return "30 days";
  if (days >= 365 && days % 365 === 0) {
    const y = Math.round(days / 365);
    return `${y} year${y === 1 ? "" : "s"}`;
  }
  if (days % 30 === 0 && days >= 30) {
    const mo = Math.round(days / 30);
    return `${mo} month${mo === 1 ? "" : "s"}`;
  }
  if (days < 7) return `${Math.round(days)} day${days === 1 ? "" : "s"}`;
  if (days < 30 && days % 7 === 0) {
    const w = Math.round(days / 7);
    return `${w} week${w === 1 ? "" : "s"}`;
  }
  return `${Math.round(days)} days`;
}

/** Map raw wallet/chain errors to a clean, actionable user-facing message. */
export function friendlyError(e: unknown): string {
  // Best-effort extraction from viem / wagmi / generic errors.
  const raw = (e as any)?.shortMessage || (e as any)?.message || String(e || "");
  const msg = String(raw);
  // User cancelled in wallet
  if (/User rejected|user denied|denied transaction|canceled|user closed/i.test(msg))
    return "You declined the request in your wallet — nothing was sent.";
  if (/insufficient funds/i.test(msg))
    return "Not enough Sepolia ETH for gas. Top up at sepoliafaucet.com and try again.";
  if (/insufficient allowance/i.test(msg))
    return "USDT spending allowance is too low. Approve the vault first.";
  if (/replacement transaction|already known/i.test(msg))
    return "A pending transaction is still in flight. Give it a few seconds and retry.";
  if (/network|chain|wrong chain/i.test(msg))
    return "Wrong network — please switch your wallet to Sepolia testnet.";
  if (/nonce/i.test(msg))
    return "Wallet got out of sync. Reset your account in MetaMask → Advanced and retry.";
  if (/timeout|RPC|503|502|504/i.test(msg))
    return "Sepolia RPC was slow. The transaction may have gone through — refresh in a moment.";
  // Relayer-specific labels surfaced by web/src/lib/zama.ts.
  const label: string | undefined = (e as any)?.label;
  if (label === "not_allowed_on_host_acl")
    return "This wallet isn't on the on-chain ACL for that ciphertext, so the relayer won't decrypt it.";
  if (label === "not_ready_for_decryption")
    return "Ciphertext is still propagating to the KMS — give it a few more seconds.";
  if (label === "rate_limited" || label === "protocol_overload")
    return "Zama's relayer is throttling requests — try again in a moment.";
  // Generic Zama relayer transient validation hiccup — usually resolved by a single retry.
  if (/validation failed|requestValidity|USER_DECRYPT|relayer|kms|coprocessor/i.test(msg))
    return "Encrypted decryption took an extra beat. Tap Reveal again — that almost always works.";
  if (/0x[0-9a-fA-F]{4,}/.test(msg) && msg.length > 120)
    return "On-chain revert. Open the developer console for the raw trace.";
  return msg.length > 220 ? msg.slice(0, 220) + "…" : msg;
}

/** True if an error from the Zama relayer looks transient and worth retrying.
 *  Permanent errors like `not_allowed_on_host_acl` are NOT retried — they
 *  mean the wallet simply isn't on the ACL and no amount of waiting helps. */
export function isTransientRelayerError(e: unknown): boolean {
  const label: string | undefined = (e as any)?.label;
  if (label === "not_allowed_on_host_acl") return false; // hard ACL miss
  if (label === "not_ready_for_decryption") return true; // KMS still syncing
  if (label === "rate_limited" || label === "protocol_overload") return true;
  if (label === "validation_failed") return false; // bad signature/payload
  const raw = (e as any)?.shortMessage || (e as any)?.message || String(e || "");
  return /validation failed|requestValidity|USER_DECRYPT retry|fetch|timeout|503|502|504|network|not_ready/i.test(
    String(raw),
  );
}

/** Validate an EVM 0x address. Lower-cases. */
export function isAddress(input: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(input.trim());
}

/** Best-effort copy. Returns true on success. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through
  }
  return false;
}
