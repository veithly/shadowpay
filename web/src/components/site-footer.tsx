import Link from "next/link";
import { Github, Twitter } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-[var(--border)] bg-[var(--surface)]/70 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-[var(--text-1)] font-semibold">
            <BrandMark size={20} className="rounded-[5px]" /> ShadowPay
          </div>
          <p className="text-[13px] text-[var(--text-3)] max-w-md">
            Confidential salary streaming powered by Zama&rsquo;s Fully Homomorphic Encryption Virtual Machine.
            Built for the OpenBuild &times; Zama 5000 cUSDT bounty (May 2026).
          </p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-[var(--text-3)]">
          <Link href="https://docs.zama.ai/protocol" target="_blank" className="hover:text-[var(--text-1)] transition-colors cursor-pointer">Zama Docs</Link>
          <Link href="https://github.com/zama-ai" target="_blank" className="hover:text-[var(--text-1)] transition-colors cursor-pointer flex items-center gap-1.5"><Github className="size-3.5" /> GitHub</Link>
          <Link href="https://twitter.com/zama_fhe" target="_blank" className="hover:text-[var(--text-1)] transition-colors cursor-pointer flex items-center gap-1.5"><Twitter className="size-3.5" /> Twitter</Link>
          <span className="text-[var(--text-muted)]">© {new Date().getFullYear()} ShadowPay demo</span>
        </div>
      </div>
    </footer>
  );
}
