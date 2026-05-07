"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

/* ────────────────────────────────────────────────────────────────────
   Lightweight, accessible primitives styled by `globals.css`.
   ──────────────────────────────────────────────────────────────────── */

type BtnVariant = "primary" | "accent" | "ghost";
type BtnSize = "sm" | "md" | "lg";

export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: BtnVariant;
    size?: BtnSize;
    loading?: boolean;
    iconLeft?: React.ReactNode;
    iconRight?: React.ReactNode;
  }
>(({ variant = "primary", size = "md", loading, iconLeft, iconRight, className, children, disabled, ...rest }, ref) => {
  const sizeCls =
    size === "sm" ? "text-[13px] px-3 py-1.5 rounded-[8px]"
    : size === "lg" ? "text-[15px] px-5 py-3 rounded-[12px]"
    : "";
  const variantCls = variant === "primary" ? "btn-primary" : variant === "accent" ? "btn-accent" : "btn-ghost";
  return (
    <button
      ref={ref}
      className={cn("btn", variantCls, sizeCls, className)}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : iconLeft}
      <span>{children}</span>
      {iconRight}
    </button>
  );
});
Button.displayName = "Button";

export function Card({ className, children }: React.PropsWithChildren<{ className?: string }>) {
  return <div className={cn("card", className)}>{children}</div>;
}

export function CardHeader({ title, subtitle, right, icon }: { title: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5">
      <div className="flex gap-3">
        {icon && <div className="size-9 rounded-[10px] bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--text-2)]">{icon}</div>}
        <div>
          <div className="text-[15px] font-semibold leading-tight tracking-tight text-[var(--text-1)]">{title}</div>
          {subtitle && <div className="text-[13px] text-[var(--text-3)] mt-1">{subtitle}</div>}
        </div>
      </div>
      {right}
    </div>
  );
}

export function CardBody({ className, children }: React.PropsWithChildren<{ className?: string }>) {
  return <div className={cn("px-5 pb-5 pt-4", className)}>{children}</div>;
}

export function CardFooter({ className, children }: React.PropsWithChildren<{ className?: string }>) {
  return (
    <div className={cn("px-5 py-3 border-t border-[var(--border)] bg-[var(--surface)] flex items-center justify-end gap-2", className)}>
      {children}
    </div>
  );
}

export function Pill({ children, tone = "default", className }: { children: React.ReactNode; tone?: "default" | "info" | "warn" | "success" | "violet" | "amber"; className?: string }) {
  const cls = tone === "default" ? "pill" : `pill pill-${tone}`;
  return <span className={cn(cls, className)}>{children}</span>;
}

export function Stat({ label, value, hint, mono = false, tone = "default" }: { label: string; value: React.ReactNode; hint?: React.ReactNode; mono?: boolean; tone?: "default" | "info" | "amber" | "violet" | "success" }) {
  const valTone =
    tone === "info" ? "text-[#7DD3FC]"
    : tone === "amber" ? "text-[#FCD34D]"
    : tone === "violet" ? "text-[#C4B5FD]"
    : tone === "success" ? "text-[#86EFAC]"
    : "text-[var(--text-1)]";
  return (
    <div className="card px-4 py-3 flex flex-col gap-1">
      <div className="text-[11px] uppercase tracking-wider text-[var(--text-3)]">{label}</div>
      <div className={cn("text-2xl font-semibold leading-none", mono && "font-mono", valTone)}>{value}</div>
      {hint && <div className="text-[12px] text-[var(--text-3)] mt-0.5">{hint}</div>}
    </div>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn("input", props.className)} />;
}

export function Label({ children, htmlFor, hint }: { children: React.ReactNode; htmlFor?: string; hint?: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="label">{children}</label>
      {hint && <div className="label-hint -mt-1 mb-1">{hint}</div>}
    </div>
  );
}

export function FieldRow({ label, hint, children, htmlFor }: { label: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="label">{label}</label>
      {children}
      {hint && <div className="label-hint">{hint}</div>}
    </div>
  );
}

export function EncryptedValue({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("ciphertext", className)}>{children}</span>;
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px bg-[var(--surface-3)] my-4", className)} />;
}

export function EmptyState({ title, hint, icon, action }: { title: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 gap-3 border border-dashed border-[var(--border-strong)] rounded-[14px] bg-[var(--surface)]">
      {icon && <div className="size-12 rounded-full bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--text-3)]">{icon}</div>}
      <div className="text-[var(--text-2)] font-medium">{title}</div>
      {hint && <div className="text-[13px] text-[var(--text-3)] max-w-md">{hint}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-[var(--surface-2)]", className)} />;
}
