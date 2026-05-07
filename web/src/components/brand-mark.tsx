import * as React from "react";
import { cn } from "@/lib/utils";

type Props = React.SVGProps<SVGSVGElement> & {
  size?: number;
};

/**
 * ShadowPay brand mark — same shield+lock glyph used in the favicon and the
 * social cards. Inlined so the in-product mark stays pixel-perfect with the
 * brand assets at /assets/logo.svg.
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
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="55%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id={`bm-glow-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#A78BFA" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect x={0} y={0} width={64} height={64} rx={16} ry={16} fill={`url(#bm-grad-${id})`} />
      <rect x={0} y={0} width={64} height={64} rx={16} ry={16} fill={`url(#bm-glow-${id})`} />

      <g transform="translate(14 12)">
        <path
          d="M18 0 L34 6 V20 C34 30 27 38 18 42 C9 38 2 30 2 20 V6 L18 0 Z"
          stroke="#1A1100"
          strokeWidth={1.5}
          fill="#1A1100"
          fillOpacity={0.92}
        />
        <rect x={11} y={20} width={14} height={12} rx={2} fill="#FBBF24" />
        <path
          d="M14 20 V16 C14 13.5 16 11.5 18 11.5 C20 11.5 22 13.5 22 16 V20"
          stroke="#FBBF24"
          strokeWidth={2.4}
          fill="none"
          strokeLinecap="round"
        />
        <circle cx={18} cy={26} r={1.6} fill="#1A1100" />
        <rect x={17.3} y={26} width={1.4} height={3.2} fill="#1A1100" />
      </g>
    </svg>
  );
}
