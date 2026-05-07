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
