"use client";

import Link from "next/link";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand-mark";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/demo", label: "Live demo" },
  { href: "/employer", label: "Employer" },
  { href: "/employee", label: "Employee" },
  { href: "/auditor", label: "Auditor" },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40">
      <div className="px-4 pt-4">
        <div className="mx-auto max-w-7xl glass-strong rounded-[18px] flex items-center justify-between gap-4 px-4 py-2.5">
          <Link href="/" className="flex items-center gap-2.5 cursor-pointer group">
            <BrandMark size={32} className="rounded-[9px] shadow-lg transition-transform group-hover:scale-[1.03]" />
            <div className="font-semibold tracking-tight">
              ShadowPay
              <span className="ml-2 align-middle inline-block text-[10px] font-medium uppercase tracking-wider text-[var(--text-2)] border border-[var(--border-strong)] rounded-md px-1.5 py-0.5">
                FHE
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1 text-[14px]">
            {NAV.map((n) => {
              const active = pathname === n.href;
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={cn(
                    "px-3 py-1.5 rounded-lg cursor-pointer transition-colors",
                    active
                      ? "bg-[var(--surface-3)] text-[var(--text-1)] shadow-[var(--shadow-sm)]"
                      : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-2)]",
                  )}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <ConnectButton
              accountStatus={{ smallScreen: "avatar", largeScreen: "address" }}
              chainStatus="icon"
              showBalance={{ smallScreen: false, largeScreen: true }}
            />
          </div>
        </div>
      </div>
    </header>
  );
}
