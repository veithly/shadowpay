import * as React from "react";
import { cn } from "@/lib/utils";

type Props = React.SVGProps<SVGSVGElement> & {
  size?: number;
};

/**
 * ShadowPay brand mark — saffron→gold rounded square with a walnut shield
 * and a cream lock inside. Same vector ships as the favicon, the apple-icon,
 * and the OG poster so the mark stays pixel-aligned everywhere.
 */
export function BrandMark({ size = 32, className, ...rest }: Props) {
  const id = React.useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="ShadowPay"
      className={cn("shrink-0", className)}
      {...rest}
    >
      <defs>
        <linearGradient id={`bm-grad-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%"   stopColor="#F0BC4A" />
          <stop offset="55%"  stopColor="#E8A317" />
          <stop offset="100%" stopColor="#B8860B" />
        </linearGradient>
        <linearGradient id={`bm-glow-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%"   stopColor="#FFFFFF" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect x={0} y={0} width={64} height={64} rx={16} ry={16} fill={`url(#bm-grad-${id})`} />
      <rect x={0} y={0} width={64} height={64} rx={16} ry={16} fill={`url(#bm-glow-${id})`} />

      <g transform="translate(14 12)">
        <path
          d="M18 0 L34 6 V20 C34 30 27 38 18 42 C9 38 2 30 2 20 V6 L18 0 Z"
          stroke="#3A2818"
          strokeWidth={1.5}
          fill="#3A2818"
          fillOpacity={0.96}
        />
        <rect x={11} y={20} width={14} height={12} rx={2} fill="#F5EFE0" />
        <path
          d="M14 20 V16 C14 13.5 16 11.5 18 11.5 C20 11.5 22 13.5 22 16 V20"
          stroke="#F5EFE0"
          strokeWidth={2.4}
          fill="none"
          strokeLinecap="round"
        />
        <circle cx={18} cy={26} r={1.6} fill="#3A2818" />
        <rect x={17.3} y={26} width={1.4} height={3.2} fill="#3A2818" />
      </g>
    </svg>
  );
}

export const Wordmark: React.FC<{
  size?: number;
  showFhe?: boolean;
  color?: string;
}> = ({ size = 64, showFhe = true, color = "var(--text-1)" }) => {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 16,
        fontSize: size,
        fontWeight: 700,
        letterSpacing: -1,
        color,
      }}
    >
      ShadowPay
      {showFhe && (
        <span
          style={{
            fontSize: size * 0.32,
            padding: `${size * 0.08}px ${size * 0.18}px`,
            borderRadius: size * 0.12,
            border: "1.5px solid var(--border-strong)",
            color: "var(--text-2)",
            fontWeight: 600,
            letterSpacing: 1.5,
            textTransform: "uppercase",
          }}
        >
          FHE
        </span>
      )}
    </span>
  );
};
