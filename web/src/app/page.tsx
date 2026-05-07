"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  Lock,
  Eye,
  Clock,
  Wallet,
  Building2,
  FileSearch,
  ArrowRight,
  Sparkles,
  Cpu,
  Banknote,
  Globe,
  Github,
} from "lucide-react";
import { Button, Card, Pill, EncryptedValue } from "@/components/ui";
import { ADDRESSES } from "@/lib/contracts";
import { shortAddr } from "@/lib/utils";

const fadeUp = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 } };

export default function LandingPage() {
  return (
    <div className="relative">
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 shadowpay-hero-glow" />
        <div className="absolute inset-0 -z-10 shadowpay-grid opacity-60" />

        <div className="mx-auto max-w-7xl px-6 pt-16 md:pt-24 pb-20 md:pb-28">
          <motion.div {...fadeUp} transition={{ duration: 0.6 }}>
            <Pill tone="amber" className="mb-6">
              <Sparkles className="size-3" />
              OpenBuild &times; Zama Bounty · 5,000 cUSDT
            </Pill>
          </motion.div>

          <motion.h1
            {...fadeUp}
            transition={{ duration: 0.6, delay: 0.05 }}
            className="text-[44px] md:text-[64px] leading-[1.05] font-semibold tracking-[-0.025em] max-w-4xl"
          >
            Encrypted salary streams.
            <br />
            <span className="bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#A78BFA] bg-clip-text text-transparent">
              Auditors still satisfied.
            </span>
          </motion.h1>

          <motion.p
            {...fadeUp}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="mt-6 max-w-2xl text-[17px] md:text-[18px] leading-relaxed text-[var(--text-2)]"
          >
            ShadowPay is the first onchain payroll where every salary rate, accrual and aggregate stays
            <em> encrypted at all times</em> — yet a tax authority can prove the company paid taxes on time.
            Powered by Zama&rsquo;s Fully Homomorphic Encryption Virtual Machine.
          </motion.p>

          <motion.div {...fadeUp} transition={{ duration: 0.6, delay: 0.15 }} className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/employer">
              <Button variant="primary" size="lg" iconRight={<ArrowRight className="size-4" />}>
                Run a confidential payroll
              </Button>
            </Link>
            <Link href="/employee">
              <Button variant="ghost" size="lg" iconLeft={<Wallet className="size-4" />}>
                I&rsquo;m an employee
              </Button>
            </Link>
            <Link href="/auditor">
              <Button variant="ghost" size="lg" iconLeft={<FileSearch className="size-4" />}>
                Auditor mode
              </Button>
            </Link>
          </motion.div>

          <motion.div {...fadeUp} transition={{ duration: 0.6, delay: 0.2 }} className="mt-10 grid grid-cols-2 md:grid-cols-4 gap-3 max-w-3xl">
            <MicroStat icon={<Lock className="size-4" />} label="Salary rates" value="Encrypted" tone="info" />
            <MicroStat icon={<Cpu className="size-4" />} label="Accrual" value="On-chain FHE" tone="violet" />
            <MicroStat icon={<Eye className="size-4" />} label="Co-workers see" value="Nothing" tone="success" />
            <MicroStat icon={<Clock className="size-4" />} label="Auditor unlock" value="Time-locked" tone="amber" />
          </motion.div>

          {/* Floating ciphertext mockup */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.25 }}
            className="mt-14 md:mt-20"
          >
            <CipherMockup />
          </motion.div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-10">
          <Pill tone="violet" className="mb-3"><Sparkles className="size-3" /> How it works</Pill>
          <h2 className="text-3xl md:text-4xl font-semibold tracking-tight max-w-2xl">
            Three roles, one ciphertext lifecycle.
          </h2>
          <p className="mt-3 text-[var(--text-2)] max-w-2xl">
            Employers commit, employees claim, auditors verify. The on-chain bytes never reveal a salary.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <RoleCard
            num="01"
            tone="amber"
            icon={<Building2 className="size-5" />}
            title="Employer · CFO"
            href="/employer"
            cta="Open the console"
            points={[
              "Create a company tenant and designate an auditor + delay window.",
              "Encrypt each salary rate locally — only the ciphertext + ZK proof hit the chain.",
              "Stream is live: vault accrues encrypted balance every second.",
            ]}
          />
          <RoleCard
            num="02"
            tone="info"
            icon={<Wallet className="size-5" />}
            title="Employee"
            href="/employee"
            cta="Open the portal"
            points={[
              "Decrypt your own balance client-side — never seen by anyone else.",
              "Claim accrued salary anytime. Zama&rsquo;s public-decrypt oracle releases the cleartext exactly once.",
              "Vault transfers USDT to your wallet. History stays encrypted.",
            ]}
          />
          <RoleCard
            num="03"
            tone="violet"
            icon={<FileSearch className="size-5" />}
            title="Tax Auditor"
            href="/auditor"
            cta="Open auditor view"
            points={[
              "After the audit window elapses, request a per-period ACL grant.",
              "Decrypt only that quarter's totals — earlier and later periods stay sealed.",
              "Issue payroll-tax statements without seeing the live company books.",
            ]}
          />
        </div>
      </section>

      {/* Feature grid */}
      <section className="mx-auto max-w-7xl px-6 py-12">
        <div className="grid md:grid-cols-3 gap-4">
          <FeatureCard
            icon={<Lock className="size-5" />}
            title="euint64 salary rates"
            body="Each rate is stored as an FHE ciphertext. The vault performs scalar multiplication & addition over encrypted handles every claim."
          />
          <FeatureCard
            icon={<Eye className="size-5" />}
            title="Per-handle ACL"
            body="Employer and employee get permanent decrypt rights on their own salary; auditors get scoped, time-gated access to per-period aggregates."
          />
          <FeatureCard
            icon={<Clock className="size-5" />}
            title="Time-locked compliance"
            body="Auditor unlock requires periodEnd + auditDelay seconds to elapse — enforced by the contract, not by an off-chain server."
          />
          <FeatureCard
            icon={<Cpu className="size-5" />}
            title="ZK input proofs"
            body="Encrypted inputs ship with a zero-knowledge proof of plaintext knowledge so a malicious employer cannot replay another company's ciphertext."
          />
          <FeatureCard
            icon={<Banknote className="size-5" />}
            title="Real USDT settlement"
            body="Funded by Zama&rsquo;s mock USDT on Sepolia. v2 swaps in cUSDT (ERC-7984) for end-to-end private payouts."
          />
          <FeatureCard
            icon={<Globe className="size-5" />}
            title="Multi-tenant"
            body="One vault contract serves any number of companies. Each tenant has its own encrypted aggregates and audit policy."
          />
        </div>
      </section>

      {/* Comparison */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <div className="mb-8">
          <Pill tone="info" className="mb-3"><Sparkles className="size-3" /> Compared to status quo</Pill>
          <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">Privacy &times; Compliance.</h2>
        </div>

        <Card className="overflow-hidden">
          <table className="table">
            <thead>
              <tr>
                <th>Capability</th>
                <th>Public chain ERC-20 payroll</th>
                <th>Off-chain SaaS (Deel / Toku)</th>
                <th className="text-[var(--primary)]">ShadowPay</th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map((row, i) => (
                <tr key={i}>
                  <td className="text-[var(--text-1)] font-medium">{row.cap}</td>
                  <td>{row.a}</td>
                  <td>{row.b}</td>
                  <td className="text-[var(--text-1)]">{row.c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="glass-strong rounded-[22px] px-8 py-14 md:px-14 md:py-20 relative overflow-hidden">
          <div className="absolute inset-0 -z-10 shadowpay-hero-glow opacity-60" />
          <div className="grid md:grid-cols-[1.4fr_1fr] gap-8 items-center">
            <div>
              <Pill tone="amber" className="mb-4"><ShieldCheck className="size-3" /> Sepolia testnet · Live now</Pill>
              <h3 className="text-3xl md:text-4xl font-semibold tracking-tight">
                Try the live demo on Sepolia.
              </h3>
              <p className="mt-4 text-[var(--text-2)] max-w-xl">
                The PayrollVault is deployed at{" "}
                <EncryptedValue className="!text-[var(--text-2)] !border-white/10 !bg-white/5">
                  {shortAddr(ADDRESSES.sepolia.PayrollVault, 6)}
                </EncryptedValue>
                . Open the console with your MetaMask, mint some test USDT, and stream a salary in &lt; 60 seconds.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/employer">
                  <Button variant="primary" size="lg" iconRight={<ArrowRight className="size-4" />}>
                    Launch a stream
                  </Button>
                </Link>
                <a href="https://github.com/zama-ai/fhevm" target="_blank" rel="noreferrer">
                  <Button variant="ghost" size="lg" iconLeft={<Github className="size-4" />}>
                    Read the FHEVM docs
                  </Button>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <SmallStat label="Encrypted types" value="euint64" mono />
              <SmallStat label="Period length" value="30 days" />
              <SmallStat label="Audit delay" value="≥ 1 day" />
              <SmallStat label="Network" value="Sepolia" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ─────────────────── Sub-components ─────────────────── */

function MicroStat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: "info" | "violet" | "amber" | "success" }) {
  const toneCls =
    tone === "info" ? "text-[#7DD3FC]"
    : tone === "violet" ? "text-[#C4B5FD]"
    : tone === "amber" ? "text-[#FCD34D]"
    : "text-[#86EFAC]";
  return (
    <div className="card px-3.5 py-3 flex items-center gap-3">
      <div className={`size-8 rounded-lg bg-white/[0.04] border border-white/[0.06] flex items-center justify-center ${toneCls}`}>{icon}</div>
      <div>
        <div className="text-[10px] uppercase tracking-wider text-[var(--text-3)]">{label}</div>
        <div className="font-semibold text-[14px] text-[var(--text-1)]">{value}</div>
      </div>
    </div>
  );
}

function RoleCard({ num, icon, title, points, href, cta, tone }: { num: string; icon: React.ReactNode; title: string; points: string[]; href: string; cta: string; tone: "amber" | "info" | "violet" }) {
  const haloCls = tone === "amber" ? "from-[#F59E0B]/30 via-[#F59E0B]/0" : tone === "info" ? "from-[#38BDF8]/30 via-[#38BDF8]/0" : "from-[#A78BFA]/30 via-[#A78BFA]/0";
  return (
    <div className="card relative overflow-hidden">
      <div className={`absolute -top-24 -right-24 size-64 rounded-full bg-gradient-radial ${haloCls} blur-3xl opacity-70`} />
      <div className="px-5 pt-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-[10px] bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-[var(--text-2)]">{icon}</div>
          <div className="text-[15px] font-semibold tracking-tight">{title}</div>
        </div>
        <span className="font-mono text-[13px] text-[var(--text-3)]">{num}</span>
      </div>
      <ul className="px-5 pt-4 pb-5 space-y-2.5">
        {points.map((p, i) => (
          <li key={i} className="text-[14px] text-[var(--text-2)] leading-relaxed flex gap-2">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--primary)]/70" />
            <span dangerouslySetInnerHTML={{ __html: p }} />
          </li>
        ))}
      </ul>
      <div className="px-5 pb-5">
        <Link href={href}>
          <Button variant="ghost" size="sm" iconRight={<ArrowRight className="size-3.5" />}>{cta}</Button>
        </Link>
      </div>
    </div>
  );
}

function FeatureCard({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="card px-5 py-5 flex flex-col gap-3 hover:border-[var(--border-strong)] transition-colors">
      <div className="size-9 rounded-[10px] bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-[var(--primary)]">{icon}</div>
      <div className="font-semibold tracking-tight text-[15px]">{title}</div>
      <p className="text-[14px] leading-relaxed text-[var(--text-2)]" dangerouslySetInnerHTML={{ __html: body }} />
    </div>
  );
}

function SmallStat({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-[12px] border border-white/[0.07] bg-white/[0.03] px-4 py-3.5">
      <div className="text-[11px] uppercase tracking-wider text-[var(--text-3)]">{label}</div>
      <div className={`text-lg font-semibold mt-0.5 ${mono ? "font-mono" : ""}`}>{value}</div>
    </div>
  );
}

function CipherMockup() {
  return (
    <div className="glass-strong rounded-[18px] p-3">
      <div className="rounded-[14px] bg-[var(--surface)]/80 border border-white/[0.06] overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-white/[0.06] text-[12px] text-[var(--text-3)]">
          <div className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-[#F87171]/70" />
            <span className="size-2.5 rounded-full bg-[#FBBF24]/70" />
            <span className="size-2.5 rounded-full bg-[#34D399]/70" />
          </div>
          <span className="ml-3 font-mono">PayrollVault.sol → on-chain state</span>
        </div>
        <div className="grid md:grid-cols-3 gap-0">
          {DEMO_ROWS.map((row, idx) => (
            <div key={idx} className={`p-5 ${idx > 0 ? "md:border-l" : ""} border-white/[0.05] flex flex-col gap-3`}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-[var(--text-3)]">{row.label}</span>
                <Pill tone={row.tone}>{row.tag}</Pill>
              </div>
              <div className={row.value === row.cipher ? "text-[var(--text-2)]" : "text-[var(--text-1)] font-semibold text-lg"}>
                {row.value === row.cipher ? <span className="ciphertext">{row.cipher}</span> : row.value}
              </div>
              <div className="text-[12px] text-[var(--text-3)]">{row.note}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const DEMO_ROWS: { label: string; tag: string; tone: "info" | "amber" | "violet" | "success"; value: string; cipher: string; note: string }[] = [
  { label: "Stream #42 · ratePerSecond", tag: "FHE", tone: "info", value: "0xa1b3…f72c", cipher: "0xa1b3…f72c", note: "euint64 ciphertext. Only employer + employee can decrypt." },
  { label: "Company aggregate · paidTotal", tag: "FHE", tone: "violet", value: "0x4d99…8e21", cipher: "0x4d99…8e21", note: "Encrypted lifetime spend across all 137 employees." },
  { label: "Auditor view (Q3 2026)", tag: "Time-locked", tone: "amber", value: "Unlocks in 12d 04h", cipher: "?", note: "ACL grant fires automatically once the period closes + delay elapses." },
];

const COMPARE = [
  { cap: "Salary amount visibility", a: "Public to anyone", b: "Hidden, but DB owner sees all", c: "Encrypted on-chain · Only employee can decrypt own balance" },
  { cap: "Aggregate company spend", a: "Public", b: "Hidden in CRM", c: "Encrypted onchain aggregate · Auditor can decrypt per period" },
  { cap: "Tax authority access", a: "Manual export, trust-based", b: "Manual export, trust-based", c: "Time-locked ACL grant · Cryptographically enforced" },
  { cap: "MEV / front-running", a: "Anyone can sandwich payroll", a2: "—", b: "—", c: "No payment data leaks pre-settlement" },
  { cap: "Server / DB compromise risk", a: "—", b: "Critical", c: "No plaintext database" },
];
