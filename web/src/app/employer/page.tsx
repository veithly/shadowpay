"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { parseAbi, type Address } from "viem";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Building2,
  Plus,
  Wallet,
  RefreshCw,
  ShieldCheck,
  Coins,
  Layers,
  Pause,
  Play,
  ChevronRight,
  Sparkles,
  CalendarRange,
  UserPlus,
  FileSpreadsheet,
} from "lucide-react";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  FieldRow,
  Input,
  Label,
  Pill,
  Skeleton,
  Stat,
  Divider,
} from "@/components/ui";
import { ConnectPrompt } from "@/components/connect-prompt";
import { EncryptedBalance } from "@/components/encrypted-balance";
import { ADDRESSES, MOCK_USDT_ABI, PAYROLL_VAULT_ABI, USDT_DECIMALS } from "@/lib/contracts";
import {
  useCompaniesForOwner,
  useStreamsForCompany,
  type CompanyView,
} from "@/lib/hooks";
import { encryptUint64ForContract } from "@/lib/zama";
import {
  annualToRate,
  fmtTime,
  formatUSDT,
  parseUSDT,
  rateToAnnual,
  shortAddr,
} from "@/lib/utils";

const VAULT = ADDRESSES.sepolia.PayrollVault as Address;
const USDT = ADDRESSES.sepolia.MockUSDT as Address;
const ERC20_ABI = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
]);

export default function EmployerPage() {
  const { address, isConnected } = useAccount();
  const owned = useCompaniesForOwner(address);
  const [selectedId, setSelectedId] = useState<bigint | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Auto-select first owned company once loaded.
  useEffect(() => {
    if (!selectedId && owned.data.length > 0) setSelectedId(owned.data[0].id);
  }, [owned.data, selectedId]);

  const selected = useMemo(
    () => owned.data.find((c) => c.id === selectedId),
    [owned.data, selectedId],
  );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <PageHeader />

      {!isConnected && <ConnectPrompt message="Connect your wallet to manage your confidential payroll." />}

      {isConnected && (
        <div className="grid lg:grid-cols-[280px_1fr] gap-6 mt-8">
          <aside className="flex flex-col gap-3">
            <Card>
              <CardHeader
                title="My companies"
                subtitle={`${owned.data.length} tenant${owned.data.length === 1 ? "" : "s"}`}
                icon={<Building2 className="size-4" />}
                right={
                  <button
                    onClick={() => owned.refresh()}
                    title="Refresh from chain"
                    className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer"
                  >
                    <RefreshCw className="size-4" />
                  </button>
                }
              />
              <div className="px-3 pb-3 pt-2 space-y-1">
                {owned.loading && Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
                {!owned.loading && owned.data.length === 0 && (
                  <div className="text-[13px] text-[var(--text-3)] px-2 py-3">
                    No companies yet. Create one to start streaming encrypted salaries.
                  </div>
                )}
                {owned.data.map((c) => (
                  <button
                    key={c.id.toString()}
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-left cursor-pointer transition-colors ${
                      selectedId === c.id ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium truncate">{c.name || `Company #${c.id}`}</div>
                      <div className="text-[11px] text-[var(--text-3)] font-mono truncate">id {c.id.toString()}</div>
                    </div>
                    <ChevronRight className={`size-4 ${selectedId === c.id ? "text-[var(--primary)]" : "text-[var(--text-3)]"}`} />
                  </button>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full mt-2"
                  iconLeft={<Plus className="size-3.5" />}
                  onClick={() => setShowCreate((s) => !s)}
                >
                  {showCreate ? "Hide form" : "New company"}
                </Button>
              </div>
            </Card>
            <UsdtFaucet />
          </aside>

          <div className="space-y-6 min-w-0">
            {showCreate && <CreateCompanyForm onCreated={() => { setShowCreate(false); owned.refresh(); }} />}
            {selected ? (
              <CompanyDashboard company={selected} />
            ) : (
              !showCreate && (
                <EmptyState
                  icon={<Building2 className="size-5" />}
                  title="Pick or create a company"
                  hint="A company is a multi-tenant container for streams. You set its auditor, audit delay and period length."
                />
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PageHeader() {
  return (
    <div className="mb-2">
      <Pill tone="amber" className="mb-3"><Building2 className="size-3" /> Employer console</Pill>
      <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">Run a confidential payroll</h1>
      <p className="mt-2 text-[var(--text-2)] max-w-2xl">
        Spin up a company tenant, fund a vault with USDT and stream encrypted salary rates to your team. The
        public chain only sees ciphertexts and aggregate liquidity — never individual amounts.
      </p>
    </div>
  );
}

/* ──────────────── USDT Faucet card ──────────────── */
function UsdtFaucet() {
  const { address } = useAccount();
  const { writeContractAsync, isPending } = useWriteContract();
  const balance = useReadContract({
    address: USDT,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { refetchInterval: 8000, enabled: !!address },
  });

  async function mint() {
    if (!address) return;
    try {
      const tx = await writeContractAsync({
        address: USDT,
        abi: MOCK_USDT_ABI,
        functionName: "mint",
        args: [address, 1_000_000n * 10n ** BigInt(USDT_DECIMALS)],
      });
      toast.success("Minting 1,000,000 USDT…", { description: `tx ${tx.slice(0, 10)}…` });
    } catch (e: any) {
      toast.error("Mint failed", { description: e?.shortMessage || e?.message });
    }
  }

  return (
    <Card>
      <CardHeader title="USDT faucet" subtitle="Sepolia mock — public mint" icon={<Coins className="size-4" />} />
      <CardBody className="space-y-3">
        <div className="text-[13px] text-[var(--text-3)]">Your wallet</div>
        <div className="text-2xl font-mono font-semibold">
          {balance.data !== undefined ? formatUSDT(balance.data as bigint) : "—"}
          <span className="ml-1 text-[12px] font-sans text-[var(--text-3)]">USDT</span>
        </div>
        <Button onClick={mint} variant="primary" size="sm" loading={isPending} iconLeft={<Sparkles className="size-3.5" />}>
          Mint 1,000,000 test USDT
        </Button>
        <div className="text-[11px] text-[var(--text-3)]">
          Token at <span className="font-mono">{shortAddr(USDT, 6)}</span>
        </div>
      </CardBody>
    </Card>
  );
}

/* ──────────────── Create company form ──────────────── */
function CreateCompanyForm({ onCreated }: { onCreated: () => void }) {
  const { writeContractAsync, isPending } = useWriteContract();
  const client = usePublicClient();
  const [name, setName] = useState("Acme Labs");
  const [auditor, setAuditor] = useState("");
  const [auditDelayDays, setAuditDelayDays] = useState("1");
  const [periodDays, setPeriodDays] = useState("30");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!auditor) return toast.error("Auditor address required");
    try {
      const tx = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "createCompany",
        args: [
          name,
          auditor as Address,
          BigInt(Number(auditDelayDays) * 86400),
          BigInt(Number(periodDays) * 86400),
        ],
      });
      toast.success("Submitting createCompany…", { description: tx.slice(0, 10) + "…" });
      await client?.waitForTransactionReceipt({ hash: tx });
      toast.success("Company created", { description: "Encrypted aggregates initialised to zero." });
      onCreated();
    } catch (e: any) {
      toast.error("Create company failed", { description: e?.shortMessage || e?.message });
    }
  }

  return (
    <Card>
      <CardHeader title="Create a company" subtitle="A tenant for streams + audit policy" icon={<Plus className="size-4" />} />
      <form onSubmit={submit}>
        <CardBody className="grid md:grid-cols-2 gap-4">
          <FieldRow label="Display name" htmlFor="name">
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Labs" />
          </FieldRow>
          <FieldRow label="Auditor address" htmlFor="auditor" hint="Tax authority or chief accountant wallet.">
            <Input id="auditor" value={auditor} onChange={(e) => setAuditor(e.target.value)} placeholder="0x…" className="font-mono" />
          </FieldRow>
          <FieldRow label="Audit delay (days)" htmlFor="ad" hint="How long after a period closes before the auditor can decrypt aggregates.">
            <Input id="ad" type="number" min={0} value={auditDelayDays} onChange={(e) => setAuditDelayDays(e.target.value)} />
          </FieldRow>
          <FieldRow label="Period length (days)" htmlFor="p" hint="Audit reporting period — typically 30 or 90 days.">
            <Input id="p" type="number" min={1} value={periodDays} onChange={(e) => setPeriodDays(e.target.value)} />
          </FieldRow>
        </CardBody>
        <div className="px-5 py-3 border-t border-white/[0.06] bg-white/[0.02] flex items-center justify-end gap-2">
          <Button type="submit" loading={isPending} iconRight={<ChevronRight className="size-4" />}>Create company</Button>
        </div>
      </form>
    </Card>
  );
}

/* ──────────────── Company dashboard ──────────────── */
function CompanyDashboard({ company }: { company: CompanyView }) {
  const { address } = useAccount();
  const streams = useStreamsForCompany(company.id);
  const [tab, setTab] = useState<"overview" | "streams" | "create-stream" | "csv">("overview");

  const liquidity = company.publicFunded - company.publicPaid;
  const periodDays = Number(company.periodLength) / 86400;
  const auditDelayDays = Number(company.auditDelay) / 86400;
  const currentPeriod = company.periodLength > 0n
    ? (BigInt(Math.floor(Date.now() / 1000)) - company.genesis) / company.periodLength
    : 0n;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-3">
              <span>{company.name || `Company #${company.id}`}</span>
              {company.paused && <Pill tone="warn">Paused</Pill>}
            </div>
          }
          subtitle={
            <span className="font-mono text-[12px]">
              id {company.id.toString()} · auditor {shortAddr(company.auditor, 6)} · period {periodDays}d · audit delay {auditDelayDays}d
            </span>
          }
          icon={<ShieldCheck className="size-4" />}
        />
        <CardBody>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat label="Public liquidity" value={`${formatUSDT(liquidity)} USDT`} hint={`Funded ${formatUSDT(company.publicFunded)} · Paid ${formatUSDT(company.publicPaid)}`} mono />
            <Stat label="Period" value={`#${currentPeriod.toString()}`} hint={`Genesis ${fmtTime(company.genesis)}`} tone="violet" />
            <Stat label="Encrypted committed" value={<EncryptedBalance handle={company.committedTotalHandle} />} hint="Total rate × duration · employer-only" tone="amber" />
            <Stat label="Encrypted paid lifetime" value={<EncryptedBalance handle={company.paidTotalHandle} />} hint="Sum of all USDT settled across employees" tone="info" />
          </div>
        </CardBody>
        <div className="px-5 py-3 border-t border-white/[0.06] bg-white/[0.02] flex flex-wrap gap-2">
          <TabBtn active={tab === "overview"} onClick={() => setTab("overview")}><Layers className="size-4" /> Overview</TabBtn>
          <TabBtn active={tab === "streams"} onClick={() => setTab("streams")}><CalendarRange className="size-4" /> Streams ({streams.data.length})</TabBtn>
          <TabBtn active={tab === "create-stream"} onClick={() => setTab("create-stream")}><UserPlus className="size-4" /> New stream</TabBtn>
          <TabBtn active={tab === "csv"} onClick={() => setTab("csv")}><FileSpreadsheet className="size-4" /> CSV import</TabBtn>
          {address?.toLowerCase() === company.owner.toLowerCase() && (
            <PauseToggleBtn company={company} />
          )}
        </div>
      </Card>

      {tab === "overview" && <FundCard company={company} />}
      {tab === "streams" && <StreamsTable companyId={company.id} streams={streams.data} loading={streams.loading} onChanged={() => streams.refresh()} />}
      {tab === "create-stream" && <CreateStreamForm company={company} onCreated={() => { setTab("streams"); streams.refresh(); }} />}
      {tab === "csv" && <CsvImportCard company={company} onCreated={() => { setTab("streams"); streams.refresh(); }} />}
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 text-[13px] rounded-[8px] cursor-pointer transition-colors ${
        active ? "bg-white/[0.08] text-[var(--text-1)]" : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-white/[0.04]"
      }`}
    >
      {children}
    </button>
  );
}

function PauseToggleBtn({ company }: { company: CompanyView }) {
  const { writeContractAsync, isPending } = useWriteContract();
  const client = usePublicClient();
  async function toggle() {
    try {
      const tx = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "setPaused",
        args: [company.id, !company.paused],
      });
      await client?.waitForTransactionReceipt({ hash: tx });
      toast.success(company.paused ? "Unpaused" : "Paused");
    } catch (e: any) {
      toast.error("Pause toggle failed", { description: e?.shortMessage || e?.message });
    }
  }
  return (
    <Button variant="ghost" size="sm" onClick={toggle} loading={isPending}>
      {company.paused ? <><Play className="size-4" /> Unpause</> : <><Pause className="size-4" /> Pause claims</>}
    </Button>
  );
}

/* ──────────────── Fund vault ──────────────── */
function FundCard({ company }: { company: CompanyView }) {
  const { address } = useAccount();
  const client = usePublicClient();
  const { writeContractAsync, isPending } = useWriteContract();
  const [amount, setAmount] = useState("10000");
  const allowance = useReadContract({
    address: USDT,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: address ? [address, VAULT] : undefined,
    query: { refetchInterval: 8000, enabled: !!address },
  });

  const wei = parseUSDT(amount);
  const needsApprove = (allowance.data as bigint | undefined ?? 0n) < wei;

  async function approve() {
    try {
      const tx = await writeContractAsync({
        address: USDT,
        abi: MOCK_USDT_ABI,
        functionName: "approve",
        args: [VAULT, 2n ** 256n - 1n],
      });
      await client?.waitForTransactionReceipt({ hash: tx });
      toast.success("Approved unlimited USDT to vault");
      allowance.refetch();
    } catch (e: any) {
      toast.error("Approve failed", { description: e?.shortMessage || e?.message });
    }
  }

  async function fund() {
    try {
      const tx = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "fund",
        args: [company.id, wei],
      });
      await client?.waitForTransactionReceipt({ hash: tx });
      toast.success(`Funded ${formatUSDT(wei)} USDT`, { description: "fundedTotal aggregate updated under FHE." });
    } catch (e: any) {
      toast.error("Fund failed", { description: e?.shortMessage || e?.message });
    }
  }

  return (
    <Card>
      <CardHeader title="Fund vault" subtitle="Public USDT in, encrypted aggregate updated under FHE." icon={<Coins className="size-4" />} />
      <CardBody>
        <div className="grid md:grid-cols-[1fr_auto_auto] gap-3 items-end">
          <FieldRow label="Amount (USDT)" htmlFor="amt">
            <Input id="amt" value={amount} onChange={(e) => setAmount(e.target.value)} type="number" min="0" />
          </FieldRow>
          {needsApprove ? (
            <Button onClick={approve} variant="ghost" loading={isPending}>1. Approve USDT</Button>
          ) : (
            <Pill tone="success">USDT allowance OK</Pill>
          )}
          <Button onClick={fund} disabled={needsApprove} loading={isPending}>
            {needsApprove ? "Approve first" : "2. Fund vault"}
          </Button>
        </div>
        <div className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-3">
          <Stat label="Current liquidity" value={`${formatUSDT(company.publicFunded - company.publicPaid)}`} hint="USDT available for claims" mono />
          <Stat label="Encrypted fundedTotal" value={<EncryptedBalance handle={company.fundedTotalHandle} />} hint="ACL: employer only" tone="amber" />
          <Stat label="Encrypted paidTotal" value={<EncryptedBalance handle={company.paidTotalHandle} />} hint="ACL: employer only" tone="info" />
        </div>
      </CardBody>
    </Card>
  );
}

/* ──────────────── Streams table ──────────────── */
function StreamsTable({ companyId, streams, loading, onChanged }: { companyId: bigint; streams: any[]; loading: boolean; onChanged: () => void }) {
  return (
    <Card>
      <CardHeader
        title="Active streams"
        subtitle={`${streams.length} encrypted streams in this company`}
        icon={<CalendarRange className="size-4" />}
        right={<button onClick={onChanged} className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer"><RefreshCw className="size-4" /></button>}
      />
      <div className="overflow-x-auto">
        {loading ? (
          <div className="p-5 space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
        ) : streams.length === 0 ? (
          <div className="p-5"><EmptyState icon={<UserPlus className="size-5" />} title="No streams yet" hint="Create your first encrypted salary stream from the New stream tab." /></div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Employee</th>
                <th>Encrypted rate (USDT/yr)</th>
                <th>Encrypted accrued</th>
                <th>Window</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {streams.map((s) => (
                <tr key={s.id.toString()}>
                  <td className="font-mono text-[var(--text-3)]">#{s.id.toString()}</td>
                  <td className="font-mono">{shortAddr(s.employee, 5)}</td>
                  <td><EncryptedBalance handle={s.ratePerSecondHandle} format="rate-sec" /></td>
                  <td><EncryptedBalance handle={s.accruedHandle} /></td>
                  <td className="text-[12px] text-[var(--text-3)]">
                    {fmtTime(s.startTime)} →<br />{s.endTime === 0n ? "open-ended" : fmtTime(s.endTime)}
                  </td>
                  <td>{s.cancelled ? <Pill tone="warn">Cancelled</Pill> : <Pill tone="success">Active</Pill>}</td>
                  <td>
                    {!s.cancelled && <CancelStreamBtn streamId={s.id} onDone={onChanged} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  );
}

function CancelStreamBtn({ streamId, onDone }: { streamId: bigint; onDone: () => void }) {
  const { writeContractAsync, isPending } = useWriteContract();
  const client = usePublicClient();
  async function go() {
    try {
      const tx = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "cancelStream",
        args: [streamId],
      });
      await client?.waitForTransactionReceipt({ hash: tx });
      toast.success(`Stream #${streamId} cancelled`);
      onDone();
    } catch (e: any) {
      toast.error("Cancel failed", { description: e?.shortMessage || e?.message });
    }
  }
  return <Button size="sm" variant="ghost" onClick={go} loading={isPending}>Cancel</Button>;
}

/* ──────────────── Create stream ──────────────── */
function CreateStreamForm({ company, onCreated }: { company: CompanyView; onCreated: () => void }) {
  const { address } = useAccount();
  const client = usePublicClient();
  const { writeContractAsync, isPending } = useWriteContract();
  const [employee, setEmployee] = useState("");
  const [annual, setAnnual] = useState("60000");
  const [days, setDays] = useState("365");
  const [encrypting, setEncrypting] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!address) return;
    if (!/^0x[0-9a-fA-F]{40}$/.test(employee)) return toast.error("Invalid employee address");
    const annualNum = Number(annual);
    if (!isFinite(annualNum) || annualNum <= 0) return toast.error("Annual must be > 0");
    const rate = annualToRate(annualNum);
    const startTime = BigInt(Math.floor(Date.now() / 1000) + 60); // 1 min in future
    const dur = BigInt(Number(days) * 86400);
    const endTime = dur > 0n ? startTime + dur : 0n;

    try {
      setEncrypting(true);
      toast.info("Encrypting salary rate locally with FHE…");
      const enc = await encryptUint64ForContract(VAULT, address as Address, rate);
      setEncrypting(false);
      toast.success("Ciphertext + ZK proof ready, sending tx…");

      const tx = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "createStream",
        args: [
          company.id,
          employee as Address,
          enc.handle,
          enc.inputProof,
          startTime,
          endTime,
          dur,
        ],
      });
      await client?.waitForTransactionReceipt({ hash: tx });
      toast.success("Stream created", { description: `Rate is on-chain as euint64 ciphertext.` });
      onCreated();
    } catch (e: any) {
      setEncrypting(false);
      toast.error("Create stream failed", { description: e?.shortMessage || e?.message });
    }
  }

  const rate = annualToRate(Number(annual) || 0);

  return (
    <Card>
      <CardHeader title="New encrypted stream" subtitle="Salary rate is encrypted in your browser before it leaves." icon={<UserPlus className="size-4" />} />
      <form onSubmit={submit}>
        <CardBody className="grid md:grid-cols-2 gap-4">
          <FieldRow label="Employee wallet" htmlFor="emp">
            <Input id="emp" value={employee} onChange={(e) => setEmployee(e.target.value)} placeholder="0x…" className="font-mono" />
          </FieldRow>
          <FieldRow label="Annual salary (USDT)" htmlFor="ann" hint={`Rate ≈ ${rate.toString()} µUSDT/sec`}>
            <Input id="ann" type="number" min={0} value={annual} onChange={(e) => setAnnual(e.target.value)} />
          </FieldRow>
          <FieldRow label="Duration (days)" htmlFor="dur" hint="0 = open-ended (committedTotal is not updated).">
            <Input id="dur" type="number" min={0} value={days} onChange={(e) => setDays(e.target.value)} />
          </FieldRow>
          <FieldRow label="Stream summary" hint="Visible only to you">
            <div className="card px-3 py-2.5 text-[13px] flex flex-col gap-1 leading-relaxed">
              <div className="flex justify-between"><span className="text-[var(--text-3)]">Rate</span><span className="font-mono">{rate.toString()} µUSDT/sec</span></div>
              <div className="flex justify-between"><span className="text-[var(--text-3)]">Annualised</span><span className="font-mono">{rateToAnnual(rate).toLocaleString(undefined, { maximumFractionDigits: 2 })} USDT/yr</span></div>
              <div className="flex justify-between"><span className="text-[var(--text-3)]">Stream type</span><span>{Number(days) > 0 ? `Fixed · ${days} days` : "Open-ended"}</span></div>
            </div>
          </FieldRow>
        </CardBody>
        <div className="px-5 py-3 border-t border-white/[0.06] bg-white/[0.02] flex items-center justify-end gap-2">
          <Button type="submit" loading={isPending || encrypting} iconRight={<ChevronRight className="size-4" />}>
            {encrypting ? "Encrypting locally…" : "Encrypt + create stream"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* ──────────────── CSV import ──────────────── */
function CsvImportCard({ company, onCreated }: { company: CompanyView; onCreated: () => void }) {
  const { address } = useAccount();
  const client = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const [csv, setCsv] = useState("address,annual_usdt,duration_days\n0x000000000000000000000000000000000000dEaD,72000,365");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  async function importAll() {
    if (!address) return;
    const lines = csv.trim().split(/\r?\n/);
    const header = lines.shift();
    if (!header) return;
    const rows = lines
      .filter(Boolean)
      .map((l) => l.split(",").map((x) => x.trim()))
      .filter((cols) => cols.length >= 3);

    if (rows.length === 0) return toast.error("No rows");
    setBusy(true);
    setProgress({ done: 0, total: rows.length });
    let done = 0;
    try {
      for (const [emp, annual, days] of rows) {
        if (!/^0x[0-9a-fA-F]{40}$/.test(emp)) {
          toast.error(`Skipping invalid address: ${emp}`);
          continue;
        }
        const rate = annualToRate(Number(annual));
        const startTime = BigInt(Math.floor(Date.now() / 1000) + 60);
        const dur = BigInt(Number(days) * 86400);
        const endTime = dur > 0n ? startTime + dur : 0n;
        const enc = await encryptUint64ForContract(VAULT, address as Address, rate);
        const tx = await writeContractAsync({
          address: VAULT,
          abi: PAYROLL_VAULT_ABI,
          functionName: "createStream",
          args: [company.id, emp as Address, enc.handle, enc.inputProof, startTime, endTime, dur],
        });
        await client?.waitForTransactionReceipt({ hash: tx });
        done += 1;
        setProgress({ done, total: rows.length });
      }
      toast.success(`Imported ${done}/${rows.length} streams.`);
      onCreated();
    } catch (e: any) {
      toast.error("Batch interrupted", { description: e?.shortMessage || e?.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="CSV import" subtitle="Each row → one encrypted stream" icon={<FileSpreadsheet className="size-4" />} />
      <CardBody className="space-y-3">
        <Label htmlFor="csv">Format: <span className="font-mono text-[12px]">address,annual_usdt,duration_days</span></Label>
        <textarea
          id="csv"
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={8}
          className="input font-mono text-[12px]"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] text-[var(--text-3)]">
            {progress ? `Encrypting + signing ${progress.done}/${progress.total}…` : "Each row triggers one local FHE encryption + one tx."}
          </span>
          <Button onClick={importAll} loading={busy}>Import & encrypt all</Button>
        </div>
      </CardBody>
    </Card>
  );
}
