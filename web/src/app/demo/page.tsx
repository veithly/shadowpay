"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Building2,
  Wallet,
  FileSearch,
  ShieldCheck,
  Coins,
  Clock,
  Eye,
  EyeOff,
  ChevronRight,
  CheckCircle2,
  Plus,
  CalendarRange,
  Sparkles,
  Unlock,
  RefreshCw,
  PartyPopper,
} from "lucide-react";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  EncryptedValue,
  FieldRow,
  Input,
  Pill,
  Skeleton,
  Stat,
} from "@/components/ui";
import { CopyableAddress } from "@/components/copyable";
import { formatUSDT, humanDuration, relativeTime } from "@/lib/utils";

/* ──────────────────────────────────────────────────────────────────
   /demo — fully client-side preview of every ShadowPay flow.

   Zero wallet, zero RPC, zero gas. Every "encrypted" value here is
   in-memory state that decrypts after a brief animated delay. The
   point is to let a reviewer feel the product end-to-end in <60s
   without installing MetaMask or claiming Sepolia ETH.
   ────────────────────────────────────────────────────────────────── */

type DemoRole = "employer" | "employee" | "auditor";

export default function DemoPage() {
  const [role, setRole] = useState<DemoRole>("employer");
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 pb-12">
      <DemoBanner />
      <DemoHeader />
      <RoleTabs role={role} onChange={setRole} />
      <div className="mt-6">
        {role === "employer" && <EmployerDemo />}
        {role === "employee" && <EmployeeDemo />}
        {role === "auditor" && <AuditorDemo />}
      </div>
      <DemoFooter />
    </div>
  );
}

/* ────────── Banner + header ────────── */
function DemoBanner() {
  return (
    <div className="mb-5 px-4 py-3 rounded-[12px] border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))] flex items-center gap-3 flex-wrap">
      <span className="size-9 rounded-[10px] bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] flex items-center justify-center text-[var(--accent-deep)]">
        <PartyPopper className="size-4" />
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-[14px] font-semibold text-[var(--text-1)]">Demo mode</div>
        <div className="text-[12px] text-[var(--text-2)] leading-snug">
          No wallet, no testnet, no gas. Every value below is mocked locally so you can feel the product in
          under a minute. Ready for the real thing? Hop into the live console.
        </div>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <Link href="/employer" className="btn btn-ghost text-[12px] px-3 py-1.5 rounded-[8px]">Open employer console</Link>
        <Link href="/employee" className="btn btn-ghost text-[12px] px-3 py-1.5 rounded-[8px]">Open employee portal</Link>
        <Link href="/auditor" className="btn btn-ghost text-[12px] px-3 py-1.5 rounded-[8px]">Open auditor view</Link>
      </div>
    </div>
  );
}

function DemoHeader() {
  return (
    <div className="mb-2">
      <Pill tone="violet" className="mb-3"><Sparkles className="size-3" /> Live walkthrough</Pill>
      <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">All three sides of confidential payroll, no MetaMask required.</h1>
      <p className="mt-2 text-[var(--text-2)] max-w-2xl">
        Switch roles below to play the part of the employer creating encrypted streams, the employee revealing
        and claiming their own salary, or the auditor unlocking a closed period. Same UI as the real app —
        every interaction is instant and reversible.
      </p>
    </div>
  );
}

function RoleTabs({ role, onChange }: { role: DemoRole; onChange: (r: DemoRole) => void }) {
  const tabs: { id: DemoRole; label: string; icon: React.ReactNode }[] = [
    { id: "employer", label: "I'm the employer", icon: <Building2 className="size-4" /> },
    { id: "employee", label: "I'm the employee", icon: <Wallet className="size-4" /> },
    { id: "auditor", label: "I'm the auditor", icon: <FileSearch className="size-4" /> },
  ];
  return (
    <div className="mt-6 inline-flex p-1 rounded-[12px] bg-[var(--surface-2)] border border-[var(--border)] gap-1 flex-wrap">
      {tabs.map((t) => {
        const active = t.id === role;
        return (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            className={`px-3 py-2 text-[13px] rounded-[8px] inline-flex items-center gap-2 cursor-pointer transition-colors ${
              active
                ? "bg-[var(--surface)] text-[var(--text-1)] shadow-[var(--shadow-sm)] border border-[var(--border-strong)]"
                : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface)]"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

function DemoFooter() {
  return (
    <div className="mt-12 text-center text-[12px] text-[var(--text-3)]">
      You just walked through the entire confidential payroll lifecycle without signing a single transaction.
      Real flows live behind the same buttons in the consoles above.
    </div>
  );
}

/* ────────── Employer demo ────────── */

const DEMO_EMPLOYER_ADDR = "0x28B4ADF3633362865f121E3F3D74B68372C55116";
const DEMO_AUDITOR_ADDR = "0x9F7eA1b61D3C2d05F4a5C4D3c2C77b9bE4c2F7A1";
const DEMO_EMPLOYEES = [
  { addr: "0xA1c0Ae39Fb9b8C012E4451B71fC6E4d4f38Ce1A2", name: "Alice (engineer)",  salary: 96_000, days: 365 },
  { addr: "0xB2d1Bf40Fc0d9D013F5562C82Fd7E5e5f49Df2B3", name: "Bob (designer)",    salary: 72_000, days: 180 },
  { addr: "0xC3e2C051Fd1e9E024F6673D93Fe8F6f6051EF3C4", name: "Carol (sales)",     salary: 60_000, days:   0 },
];

function EmployerDemo() {
  const [companyExists, setCompanyExists] = useState(false);
  const [funded, setFunded] = useState(0);
  const [streams, setStreams] = useState<typeof DEMO_EMPLOYEES>([]);
  const [stage, setStage] = useState<"create" | "fund" | "stream" | "done">("create");

  function createCompany() {
    setCompanyExists(true);
    toast.success("Company created", { description: "All payroll totals encrypted and start at zero. (Demo)" });
    setStage("fund");
  }

  async function fundVault(amount: number) {
    toast.info("Approving USDT…", { description: "First-time setup is one-and-done. (Demo)" });
    await sleep(700);
    toast.info("Funding the vault…", { description: "Public USDT in, encrypted total bumps. (Demo)" });
    await sleep(700);
    setFunded((f) => f + amount);
    toast.success(`Vault topped up with ${amount.toLocaleString()} USDT`);
    setStage("stream");
  }

  async function addStream(emp: typeof DEMO_EMPLOYEES[number]) {
    toast.info("Encrypting salary in your browser…", {
      description: "Even the chain won't see this number — only employer, employee and auditor can decrypt it.",
    });
    await sleep(800);
    setStreams((s) => [...s, emp]);
    toast.success(`Stream live for ${emp.name}`, { description: "Salary starts accruing immediately. (Demo)" });
  }

  useEffect(() => {
    if (streams.length >= DEMO_EMPLOYEES.length && stage !== "done") setStage("done");
  }, [streams.length, stage]);

  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-6">
      <div className="space-y-5 min-w-0">
        <ProgressBar
          steps={[
            { id: "create", label: "Create the company", done: stage !== "create" },
            { id: "fund", label: "Top up the vault", done: stage === "stream" || stage === "done" },
            { id: "stream", label: "Add a few employees", done: stage === "done" },
          ]}
          current={stage as string}
        />

        {!companyExists ? (
          <Card>
            <CardHeader title="Step 1 · Create your company" subtitle="A tenant container with audit policy. Demo wallet pre-filled." icon={<Plus className="size-4" />} />
            <CardBody className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <FieldRow label="Company name">
                  <Input defaultValue="Acme Labs (demo)" disabled />
                </FieldRow>
                <FieldRow label="Reporting period">
                  <div className="flex items-center gap-2">
                    <Input defaultValue="30" disabled className="max-w-[120px]" /> <span className="text-[13px] text-[var(--text-3)]">days</span>
                  </div>
                </FieldRow>
                <FieldRow label="Auditor wallet">
                  <CopyableAddress address={DEMO_AUDITOR_ADDR} chars={5} />
                </FieldRow>
                <FieldRow label="Audit delay">
                  <div className="flex items-center gap-2">
                    <Input defaultValue="1" disabled className="max-w-[120px]" /> <span className="text-[13px] text-[var(--text-3)]">days</span>
                  </div>
                </FieldRow>
              </div>
              <div className="flex items-center justify-end">
                <Button onClick={createCompany} iconRight={<ChevronRight className="size-4" />}>Create company</Button>
              </div>
            </CardBody>
          </Card>
        ) : (
          <Card>
            <CardHeader
              title={
                <div className="flex items-center gap-2 flex-wrap">
                  <span>Acme Labs (demo)</span>
                  <Pill tone="success">Active</Pill>
                </div>
              }
              subtitle={
                <span className="text-[12px] inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--text-2)]">
                  <span className="text-[var(--text-3)]">Auditor</span>
                  <CopyableAddress address={DEMO_AUDITOR_ADDR} chars={4} />
                  <span className="text-[var(--text-3)]">·</span>
                  <span>Period <strong className="font-medium">30 days</strong></span>
                  <span className="text-[var(--text-3)]">·</span>
                  <span>Audit delay <strong className="font-medium">1 day</strong></span>
                </span>
              }
              icon={<ShieldCheck className="size-4" />}
            />
            <CardBody>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Stat label="Available to claim" value={`${(funded - streams.length * 4).toLocaleString()} USDT`} hint="Public liquidity in the vault" mono />
                <Stat label="Current period" value="#0" hint="Started just now" tone="violet" />
                <Stat label="Committed payroll (encrypted)" value={<MockEncrypted value={`${(streams.reduce((a, s) => a + s.salary, 0)).toLocaleString()} USDT/yr`} />} tone="amber" hint="Sum of all running streams · only you can decrypt" />
                <Stat label="Lifetime paid (encrypted)" value={<MockEncrypted value={`${(streams.length * 4).toLocaleString()} USDT`} />} tone="info" hint="Includes claims by your team" />
              </div>
            </CardBody>
          </Card>
        )}

        {companyExists && (
          <Card>
            <CardHeader title="Step 2 · Top up the vault" subtitle="USDT in, encrypted total updates under FHE." icon={<Coins className="size-4" />} />
            <CardBody className="space-y-3">
              <div className="grid md:grid-cols-[1fr_auto] gap-3 items-end">
                <FieldRow label="Amount" hint={`Currently funded: ${funded.toLocaleString()} USDT`}>
                  <div className="flex items-center gap-2">
                    <Input defaultValue="50000" disabled />
                    <span className="text-[13px] text-[var(--text-3)]">USDT</span>
                  </div>
                </FieldRow>
                <Button
                  onClick={() => fundVault(50_000)}
                  iconLeft={<Coins className="size-4" />}
                >
                  {funded === 0 ? "Approve & fund 50,000 USDT" : "Fund 50,000 USDT"}
                </Button>
              </div>
              <Pill tone="success">USDT allowance ready · funding is one click</Pill>
            </CardBody>
          </Card>
        )}

        {companyExists && funded > 0 && (
          <Card>
            <CardHeader title="Step 3 · Add your team" subtitle="Each salary is encrypted in your browser before it ever touches the chain." icon={<CalendarRange className="size-4" />} />
            <CardBody>
              <div className="space-y-3">
                {DEMO_EMPLOYEES.map((emp) => {
                  const added = streams.find((s) => s.addr === emp.addr);
                  return (
                    <div key={emp.addr} className="flex items-center justify-between gap-3 p-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="size-9 rounded-[10px] bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)]">
                          <Wallet className="size-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-medium truncate">{emp.name}</div>
                          <div className="text-[12px] text-[var(--text-3)] truncate inline-flex items-center gap-1.5">
                            <CopyableAddress address={emp.addr} chars={4} withLink={false} />
                            <span>·</span>
                            <span>{emp.salary.toLocaleString()} USDT/yr · {emp.days === 0 ? "open-ended" : humanDuration(emp.days * 86400)}</span>
                          </div>
                        </div>
                      </div>
                      {added ? (
                        <Pill tone="success"><CheckCircle2 className="size-3" /> Streaming</Pill>
                      ) : (
                        <Button size="sm" onClick={() => addStream(emp)}>Encrypt & start</Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardBody>
          </Card>
        )}

        {streams.length > 0 && (
          <Card>
            <CardHeader title="Live streams" subtitle={`${streams.length} confidential ${streams.length === 1 ? "stream" : "streams"} running`} icon={<CalendarRange className="size-4" />} />
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Yearly salary</th>
                    <th>Accrued (encrypted)</th>
                    <th>Schedule</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {streams.map((s, i) => (
                    <tr key={s.addr}>
                      <td><CopyableAddress address={s.addr} chars={4} withLink={false} /></td>
                      <td><MockEncrypted value={`${s.salary.toLocaleString()} USDT/yr`} /></td>
                      <td><MockEncrypted value={`${((i + 1) * 1.32).toFixed(2)} USDT`} /></td>
                      <td className="text-[12px] text-[var(--text-3)]">
                        Started moments ago<br />{s.days === 0 ? "Runs indefinitely" : `Ends in ${humanDuration(s.days * 86400)}`}
                      </td>
                      <td><Pill tone="success">Active</Pill></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      <SidePanel role="employer" funded={funded} streamsCount={streams.length} />
    </div>
  );
}

/* ────────── Employee demo ────────── */

type DemoStream = { id: number; companyName: string; salary: number; rateSec: number; accrued: number; days: number; cancelled: boolean };

function EmployeeDemo() {
  const [streams, setStreams] = useState<DemoStream[]>([
    { id: 1, companyName: "Acme Labs", salary: 96_000, rateSec: 96_000 / (365 * 86400), accrued: 23.41, days: 365, cancelled: false },
    { id: 2, companyName: "Beacon Foundation", salary: 24_000, rateSec: 24_000 / (365 * 86400), accrued: 6.05, days: 0, cancelled: false },
  ]);
  const [step, setStep] = useState<{ id: number; phase: "idle" | "snapshot" | "decrypt" | "settle" | "done" } | null>(null);

  // Auto-tick the accrued amount so it feels alive.
  useEffect(() => {
    const t = setInterval(() => {
      setStreams((s) => s.map((x) => x.cancelled ? x : { ...x, accrued: x.accrued + x.rateSec * 1 }));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  async function claim(stream: DemoStream) {
    setStep({ id: stream.id, phase: "snapshot" });
    await sleep(700);
    setStep({ id: stream.id, phase: "decrypt" });
    await sleep(700);
    setStep({ id: stream.id, phase: "settle" });
    await sleep(700);
    const claimedAmount = stream.accrued;
    setStreams((s) => s.map((x) => x.id === stream.id ? { ...x, accrued: 0 } : x));
    setStep({ id: stream.id, phase: "done" });
    toast.success(`Claimed ${claimedAmount.toFixed(4)} USDT`, {
      description: "USDT is in your wallet. Future earnings keep streaming, encrypted. (Demo)",
    });
    await sleep(2000);
    setStep(null);
  }

  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-6">
      <Card>
        <CardHeader
          title="Your salary streams"
          subtitle={
            <span className="inline-flex items-center gap-1.5 text-[12px]">
              Routed to <CopyableAddress address={DEMO_EMPLOYEES[0].addr} chars={4} />
            </span>
          }
          icon={<Wallet className="size-4" />}
          right={
            <button className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer" title="Refresh from chain (demo)">
              <RefreshCw className="size-4" />
            </button>
          }
        />
        <CardBody>
          <div className="grid lg:grid-cols-2 gap-4">
            {streams.map((s) => (
              <div key={s.id} className="card overflow-hidden">
                <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="size-10 rounded-[12px] bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)]">
                      <ShieldCheck className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold tracking-tight text-[15px]">{s.companyName}</div>
                      <div className="text-[12px] text-[var(--text-3)]">started 3 hours ago · paid by {s.companyName}</div>
                    </div>
                  </div>
                  <Pill tone="success">Streaming</Pill>
                </div>
                <div className="px-5 pb-4 grid grid-cols-2 gap-3">
                  <Stat
                    label="Yearly salary"
                    value={<MockEncrypted value={`${s.salary.toLocaleString()} USDT/yr`} />}
                    hint="Only you and your employer can decrypt"
                    tone="info"
                  />
                  <Stat
                    label="Available to claim"
                    value={<MockEncrypted value={`${s.accrued.toFixed(4)} USDT`} key={s.accrued.toFixed(2)} />}
                    hint="Updates every second"
                    tone="amber"
                  />
                  <Stat
                    label="Stream window"
                    value={<span className="text-[14px]">Started 3 hours ago</span>}
                    hint={s.days === 0 ? "Runs indefinitely" : `Ends in ${humanDuration(s.days * 86400)}`}
                  />
                  <Stat
                    label="Lifetime received"
                    value={<MockEncrypted value={`${(s.id === 1 ? 134.22 : 12.05).toFixed(2)} USDT`} />}
                    hint="Sum of all your past claims"
                    tone="violet"
                  />
                </div>
                <div className="border-t border-[var(--border)] bg-[var(--surface)] px-5 py-4">
                  {(step?.id !== s.id || step?.phase === "idle") && (
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                      <div className="text-[13px] text-[var(--text-2)] leading-relaxed max-w-md">
                        One tap claims everything you've earned so far. We'll show you the exact amount before
                        sending it to your wallet.
                      </div>
                      <Button onClick={() => claim(s)} variant="accent" iconRight={<ChevronRight className="size-4" />}>
                        <Coins className="size-4" /> Claim now
                      </Button>
                    </div>
                  )}
                  {step?.id === s.id && step.phase !== "idle" && step.phase !== "done" && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-3 flex-wrap">
                        <ProgressDot active={step.phase === "snapshot"} done={step.phase !== "snapshot"} label="Snapshot what you've earned" />
                        <Connector />
                        <ProgressDot active={step.phase === "decrypt"} done={step.phase === "settle" || step.phase === "done" as any} label="Reveal it just to the vault" />
                        <Connector />
                        <ProgressDot active={step.phase === "settle"} done={step.phase === "done" as any} label="Send the USDT to you" />
                      </div>
                      <div className="text-[12px] text-[var(--text-3)]">
                        Demo flow — in the real app each step takes one wallet signature.
                      </div>
                    </div>
                  )}
                  {step?.id === s.id && step.phase === "done" && (
                    <div className="text-[13px] text-[var(--success)] flex items-center gap-2">
                      <CheckCircle2 className="size-4" />
                      <span>Sent to your wallet. Future earnings keep streaming, encrypted.</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>
      <SidePanel role="employee" />
    </div>
  );
}

/* ────────── Auditor demo ────────── */

function AuditorDemo() {
  const periods = [
    { id: 0, label: "Period 0", started: "2 months ago", ended: "1 month ago", state: "unlockable" as const },
    { id: 1, label: "Period 1", started: "1 month ago", ended: "in 6 days", state: "current" as const },
  ];
  const [unlocked, setUnlocked] = useState<number[]>([]);

  async function unlock(id: number) {
    toast.info(`Unlocking period ${id}…`, { description: "One wallet signature in the real app." });
    await sleep(700);
    setUnlocked((u) => [...u, id]);
    toast.success(`Period ${id} unlocked`, { description: "You can now decrypt this period's totals." });
  }

  const unlockableCount = periods.filter((p) => p.state === "unlockable" && !unlocked.includes(p.id)).length;

  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-6">
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-3 flex-wrap">
              <span>Acme Labs (demo)</span>
              <Pill tone="info">Period 30 days</Pill>
              <Pill tone="amber">Audit delay 1 day</Pill>
            </div>
          }
          subtitle={
            <span className="text-[12px] inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--text-2)]">
              <span className="text-[var(--text-3)]">Owner</span>
              <CopyableAddress address={DEMO_EMPLOYER_ADDR} chars={4} />
              <span className="text-[var(--text-3)]">·</span>
              <span>Streaming since 2 months ago</span>
            </span>
          }
          icon={<ShieldCheck className="size-4" />}
        />
        <CardBody>
          {unlockableCount > 0 ? (
            <div className="text-[13px] mb-4 px-3.5 py-2.5 rounded-[10px] bg-[color-mix(in_srgb,var(--accent)_8%,var(--surface))] border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] text-[var(--text-1)] flex items-center gap-2">
              <Unlock className="size-4 text-[var(--accent-deep)]" />
              <span>{unlockableCount} period ready to unlock — one wallet signature each.</span>
            </div>
          ) : (
            <div className="text-[13px] text-[var(--text-2)] mb-4 leading-relaxed">
              All eligible periods unlocked. Future periods stay sealed until their delay elapses.
            </div>
          )}
          <table className="table">
            <thead>
              <tr>
                <th>Period</th>
                <th>Window</th>
                <th>Status</th>
                <th>Total paid (USDT)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {periods.map((p) => (
                <tr key={p.id}>
                  <td className="font-medium">#{p.id}</td>
                  <td className="text-[12px] text-[var(--text-3)] leading-snug">
                    <div>{p.started}</div>
                    <div>→ {p.ended}</div>
                  </td>
                  <td>
                    {unlocked.includes(p.id) ? (
                      <Pill tone="success"><Unlock className="size-3" /> Unlocked</Pill>
                    ) : p.state === "current" ? (
                      <Pill><Clock className="size-3" /> In progress</Pill>
                    ) : (
                      <Pill tone="amber"><Clock className="size-3" /> Ready to unlock</Pill>
                    )}
                  </td>
                  <td>
                    {unlocked.includes(p.id) ? (
                      <MockEncrypted value="42,318.94 USDT" />
                    ) : p.state === "unlockable" ? (
                      <span className="text-[12px] text-[var(--text-3)]">unlock to reveal</span>
                    ) : (
                      <span className="text-[12px] text-[var(--text-3)]">—</span>
                    )}
                  </td>
                  <td>
                    {unlocked.includes(p.id) ? (
                      <span className="inline-flex items-center gap-1 text-[12px] text-[var(--success)]">
                        <CheckCircle2 className="size-3.5" /> Decryptable
                      </span>
                    ) : p.state === "unlockable" ? (
                      <Button size="sm" variant="accent" onClick={() => unlock(p.id)} iconLeft={<Unlock className="size-3.5" />}>Unlock</Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <SidePanel role="auditor" />
    </div>
  );
}

/* ────────── Shared bits ────────── */

function MockEncrypted({ value }: { value: string }) {
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function reveal() {
    setBusy(true);
    await sleep(550);
    setRevealed(true);
    setBusy(false);
  }

  if (revealed) {
    return (
      <div className="flex items-center gap-2">
        <span className="font-mono text-[15px] font-semibold text-[var(--text-1)]">{value}</span>
        <button
          onClick={() => setRevealed(false)}
          title="Hide again"
          className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer transition-colors"
        >
          <EyeOff className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <EncryptedValue className="!font-mono">encrypted</EncryptedValue>
      <Button variant="ghost" size="sm" onClick={reveal} loading={busy} iconLeft={!busy ? <Eye className="size-3.5" /> : undefined}>
        Reveal
      </Button>
    </div>
  );
}

function ProgressBar({ steps, current }: { steps: { id: string; label: string; done: boolean }[]; current: string }) {
  return (
    <div className="card px-4 py-3">
      <div className="flex items-center gap-2 flex-wrap">
        {steps.map((s, i) => {
          const isCurrent = s.id === current;
          return (
            <div key={s.id} className="flex items-center gap-2">
              <span className={`size-6 rounded-full flex items-center justify-center text-[12px] font-medium ${
                s.done ? "bg-[var(--success)] text-white"
                  : isCurrent ? "bg-[var(--primary)] text-[var(--primary-on)]"
                  : "bg-[var(--surface-3)] text-[var(--text-3)] border border-[var(--border-strong)]"
              }`}>
                {s.done ? <CheckCircle2 className="size-3.5" /> : i + 1}
              </span>
              <span className={`text-[13px] ${isCurrent ? "font-medium text-[var(--text-1)]" : "text-[var(--text-2)]"}`}>{s.label}</span>
              {i < steps.length - 1 && <span className="size-1 rounded-full bg-[var(--border-strong)] mx-2" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ProgressDot({ active, done, label }: { active: boolean; done: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`size-3 rounded-full transition-all ${
        done ? "bg-[var(--success)]" : active ? "bg-[var(--primary)] animate-pulse" : "bg-[var(--surface-3)] border border-[var(--border-strong)]"
      }`} />
      <span className={`text-[12px] ${active ? "text-[var(--text-1)]" : "text-[var(--text-3)]"}`}>{label}</span>
    </div>
  );
}

function Connector() {
  return <span className="h-px flex-1 bg-[var(--border-strong)] min-w-4" />;
}

function SidePanel({ role, funded, streamsCount }: { role: DemoRole; funded?: number; streamsCount?: number }) {
  const copy = {
    employer: {
      title: "What just happened",
      bullets: [
        "Your company tenant lives on-chain. Anyone can verify it exists.",
        "Vault liquidity is public USDT — visible to all. Individual salaries are not.",
        "Each stream's rate is encrypted under FHE. Only you, the employee and the auditor can ever decrypt.",
      ],
      cta: { href: "/employer", label: "Try it for real on Sepolia" },
    },
    employee: {
      title: "What just happened",
      bullets: [
        "The encrypted accrued amount lives in your wallet's view, never seen by your employer's competitors.",
        "Claiming triggers Zama's public-decrypt oracle one time, just to settle the USDT transfer.",
        "Future earnings continue accruing under FHE — no recurring leak of your salary.",
      ],
      cta: { href: "/employee", label: "Open the live employee portal" },
    },
    auditor: {
      title: "What just happened",
      bullets: [
        "You can only unlock periods after their reporting window closes plus the audit-delay buffer.",
        "Unlocking is granular — one period at a time, never live payroll.",
        "The contract enforces every grant — no off-chain trust required.",
      ],
      cta: { href: "/auditor", label: "Open the live auditor view" },
    },
  } as const;

  const c = copy[role];

  return (
    <motion.aside
      key={role}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4"
    >
      <Card>
        <CardHeader title={c.title} icon={<Sparkles className="size-4" />} />
        <CardBody>
          <ul className="text-[13px] text-[var(--text-2)] space-y-2 leading-relaxed">
            {c.bullets.map((b) => (
              <li key={b} className="flex gap-2">
                <span className="mt-1.5 size-1.5 rounded-full bg-[var(--accent)] flex-none" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <Link href={c.cta.href} className="btn btn-primary text-[13px] w-full justify-center">
              {c.cta.label}
              <ChevronRight className="size-4" />
            </Link>
          </div>
        </CardBody>
      </Card>
      {role === "employer" && (
        <Card>
          <CardHeader title="Demo state" icon={<Building2 className="size-4" />} />
          <CardBody className="space-y-2 text-[13px] text-[var(--text-2)]">
            <div className="flex justify-between"><span className="text-[var(--text-3)]">Vault funded</span><span>{(funded ?? 0).toLocaleString()} USDT</span></div>
            <div className="flex justify-between"><span className="text-[var(--text-3)]">Active streams</span><span>{streamsCount ?? 0}</span></div>
          </CardBody>
        </Card>
      )}
    </motion.aside>
  );
}

function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}
