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
  Wand2,
  Trash2,
  HelpCircle,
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
import { AddressInput } from "@/components/address-input";
import { CopyableAddress } from "@/components/copyable";
import { NetworkBanner } from "@/components/network-banner";
import { ADDRESSES, MOCK_USDT_ABI, PAYROLL_VAULT_ABI, USDT_DECIMALS } from "@/lib/contracts";
import {
  useCompaniesForOwner,
  useStreamsForCompany,
  type CompanyView,
} from "@/lib/hooks";
import { encryptUint64ForContract } from "@/lib/zama";
import { DEMO_ROLE_ADDRESSES } from "@/lib/wagmi";
import {
  annualToRate,
  formatUSDT,
  friendlyError,
  humanDuration,
  isAddress,
  parseUSDT,
  rateToAnnual,
  relativeTime,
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
      <NetworkBanner />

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
                      selectedId === c.id ? "bg-[var(--surface-3)] shadow-[var(--shadow-sm)]" : "hover:bg-[var(--surface-2)]"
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
      await writeContractAsync({
        address: USDT,
        abi: MOCK_USDT_ABI,
        functionName: "mint",
        args: [address, 1_000_000n * 10n ** BigInt(USDT_DECIMALS)],
      });
      toast.success("Minting 1,000,000 test USDT…", {
        description: "Sit tight — your balance updates in ~10 seconds.",
      });
    } catch (e) {
      toast.error("Couldn't mint test USDT", { description: friendlyError(e) });
    }
  }

  return (
    <Card>
      <CardHeader
        title="Test USDT faucet"
        subtitle="Free Sepolia mock USDT — fund your demo in one click"
        icon={<Coins className="size-4" />}
      />
      <CardBody className="space-y-3">
        <div className="text-[13px] text-[var(--text-3)]">Your wallet balance</div>
        <div className="text-2xl font-mono font-semibold">
          {balance.data !== undefined ? formatUSDT(balance.data as bigint) : "—"}
          <span className="ml-1 text-[12px] font-sans text-[var(--text-3)]">USDT</span>
        </div>
        <Button onClick={mint} variant="primary" size="sm" loading={isPending} iconLeft={<Sparkles className="size-3.5" />}>
          Mint 1,000,000 test USDT
        </Button>
        <div className="text-[11px] text-[var(--text-3)] flex items-center gap-1.5">
          <span>Token</span>
          <CopyableAddress address={USDT} chars={4} />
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
  // Pre-fill auditor with the demo auditor wallet if env keys are configured.
  // Saves the recording-time host from copy-pasting a 42-character hex.
  const [auditor, setAuditor] = useState<string>(() => DEMO_ROLE_ADDRESSES.auditor ?? "");
  // Period + delay are stored as raw seconds so we can support the
  // sub-day "5 min demo" preset without juggling units in submit().
  const [periodSec, setPeriodSec] = useState<number>(30 * 86400);
  const [auditDelaySec, setAuditDelaySec] = useState<number>(86400);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isAddress(auditor)) {
      return toast.error("Enter a valid auditor wallet", {
        description: "It should look like 0x followed by 40 hex characters.",
      });
    }
    if (!Number.isFinite(periodSec) || periodSec < 60) {
      return toast.error("Period length must be at least 1 minute");
    }
    if (!Number.isFinite(auditDelaySec) || auditDelaySec < 0) {
      return toast.error("Audit delay can't be negative");
    }
    try {
      const tx = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "createCompany",
        args: [
          name,
          auditor as Address,
          BigInt(Math.floor(auditDelaySec)),
          BigInt(Math.floor(periodSec)),
        ],
      });
      toast.info("Creating your company on Sepolia…", { description: "We'll let you know once the network confirms." });
      await client?.waitForTransactionReceipt({ hash: tx });
      toast.success("Company created", { description: "All payroll totals are encrypted and start at zero." });
      onCreated();
    } catch (e) {
      toast.error("Couldn't create the company", { description: friendlyError(e) });
    }
  }

  return (
    <Card>
      <CardHeader
        title="Create a company"
        subtitle="One tenant container for your team + audit policy"
        icon={<Plus className="size-4" />}
      />
      <form onSubmit={submit}>
        <CardBody className="grid md:grid-cols-2 gap-4">
          <FieldRow label="Company name" htmlFor="name" hint="Just a display label — only you and your team see it.">
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Labs" />
          </FieldRow>
          <FieldRow label="Auditor wallet" htmlFor="auditor" hint="The trusted reviewer (CFO, accountant, tax body) who can decrypt period totals.">
            <AddressInput
              id="auditor"
              value={auditor}
              onChange={setAuditor}
              placeholder="0x… auditor wallet"
              selfLabel="I'm the auditor (use my wallet)"
              demoRoles={["auditor"]}
            />
          </FieldRow>
          <FieldRow
            label="Audit reporting period"
            htmlFor="p"
            hint="Auditors get one decryption window per period. Use the 5 min preset to demo the unlock flow live."
          >
            <DurationPicker
              id="p"
              value={periodSec}
              onChange={setPeriodSec}
              presets={PERIOD_PRESETS}
            />
          </FieldRow>
          <FieldRow
            label="Audit delay"
            htmlFor="ad"
            hint="Cool-down between period end and auditor unlock. Pick 'Now' to skip the wait during recordings."
          >
            <DurationPicker
              id="ad"
              value={auditDelaySec}
              onChange={setAuditDelaySec}
              presets={DELAY_PRESETS}
              allowZero
            />
          </FieldRow>
        </CardBody>
        <div className="px-5 py-3 border-t border-[var(--border)] bg-[var(--surface)] flex items-center justify-end gap-2">
          <Button type="submit" loading={isPending} iconRight={<ChevronRight className="size-4" />}>Create company</Button>
        </div>
      </form>
    </Card>
  );
}

type DurationPreset = { label: string; sec: number; demo?: boolean };

const PERIOD_PRESETS: DurationPreset[] = [
  { label: "5 min", sec: 5 * 60, demo: true },
  { label: "1 hr", sec: 3600 },
  { label: "1 day", sec: 86400 },
  { label: "7 days", sec: 7 * 86400 },
  { label: "30 days", sec: 30 * 86400 },
  { label: "90 days", sec: 90 * 86400 },
];

const DELAY_PRESETS: DurationPreset[] = [
  { label: "Now", sec: 0, demo: true },
  { label: "1 hr", sec: 3600 },
  { label: "1 day", sec: 86400 },
  { label: "7 days", sec: 7 * 86400 },
];

/**
 * Friendlier than two number inputs side-by-side: chip presets cover 95%
 * of real-world cases and the "5 min" / "Now" demo chips let recording
 * hosts walk through the full audit unlock flow on camera.
 */
function DurationPicker({
  id,
  value,
  onChange,
  presets,
  allowZero,
}: {
  id?: string;
  value: number;
  onChange: (sec: number) => void;
  presets: DurationPreset[];
  allowZero?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" id={id}>
      {presets.map((p) => {
        const active = p.sec === value;
        return (
          <button
            key={p.label}
            type="button"
            onClick={() => onChange(p.sec)}
            className={`text-[12px] px-2.5 py-1 rounded-[8px] border cursor-pointer transition-colors ${
              active
                ? "bg-[var(--accent)] border-[var(--accent-deep)] text-[var(--accent-ink)] font-medium"
                : "bg-[var(--surface-2)] border-[var(--border)] text-[var(--text-2)] hover:bg-[var(--surface-3)]"
            } ${p.demo && !active ? "border-dashed" : ""}`}
            title={p.demo ? "Demo / fast preset for recording" : `${p.sec.toLocaleString()} seconds`}
          >
            {p.label}
          </button>
        );
      })}
      {!presets.some((p) => p.sec === value) && (
        <span className="text-[11px] font-mono text-[var(--text-3)] ml-1">
          ≈ {humanDuration(BigInt(value))}{!allowZero && value < 60 ? " · too short" : ""}
        </span>
      )}
    </div>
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
            <span className="text-[12px] inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--text-2)]">
              <span className="text-[var(--text-3)]">Auditor</span>
              <CopyableAddress address={company.auditor} chars={4} />
              <span className="text-[var(--text-3)]">·</span>
              <span>Period <strong className="font-medium">{humanDuration(company.periodLength)}</strong></span>
              <span className="text-[var(--text-3)]">·</span>
              <span>Audit delay <strong className="font-medium">{humanDuration(company.auditDelay)}</strong></span>
            </span>
          }
          icon={<ShieldCheck className="size-4" />}
        />
        <CardBody>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat label="Available to claim" value={`${formatUSDT(liquidity)} USDT`} hint={`Funded ${formatUSDT(company.publicFunded)} · Paid out ${formatUSDT(company.publicPaid)}`} mono />
            <Stat label="Current period" value={`#${currentPeriod.toString()}`} hint={`Started ${relativeTime(company.genesis)}`} tone="violet" />
            <Stat label="Committed payroll (encrypted)" value={<EncryptedBalance handle={company.committedTotalHandle} />} hint="Total promised salaries · only you can decrypt" tone="amber" />
            <Stat label="Lifetime paid (encrypted)" value={<EncryptedBalance handle={company.paidTotalHandle} />} hint="Sum settled across all employees" tone="info" />
          </div>
        </CardBody>
        <div className="px-5 py-3 border-t border-[var(--border)] bg-[var(--surface)] flex flex-wrap gap-2">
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
        active ? "bg-[var(--surface-3)] text-[var(--text-1)] shadow-[var(--shadow-sm)]" : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-2)]"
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
      toast.success(company.paused ? "Claims resumed" : "Claims paused", {
        description: company.paused
          ? "Employees can claim accrued USDT again."
          : "Existing balances keep accruing — only withdrawals are blocked.",
      });
    } catch (e) {
      toast.error("Couldn't change claim state", { description: friendlyError(e) });
    }
  }
  return (
    <Button variant="ghost" size="sm" onClick={toggle} loading={isPending}>
      {company.paused ? <><Play className="size-4" /> Resume claims</> : <><Pause className="size-4" /> Pause claims</>}
    </Button>
  );
}

/* ──────────────── Fund vault ──────────────── */
function FundCard({ company }: { company: CompanyView }) {
  const { address } = useAccount();
  const client = usePublicClient();
  const { writeContractAsync, isPending } = useWriteContract();
  const [amount, setAmount] = useState("10000");
  const [step, setStep] = useState<"idle" | "approving" | "funding">("idle");

  const allowance = useReadContract({
    address: USDT,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: address ? [address, VAULT] : undefined,
    query: { refetchInterval: 8000, enabled: !!address },
  });
  const balance = useReadContract({
    address: USDT,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { refetchInterval: 8000, enabled: !!address },
  });

  const wei = amount ? parseUSDT(amount) : 0n;
  const needsApprove = (allowance.data as bigint | undefined ?? 0n) < wei;
  const myBal = (balance.data as bigint | undefined) ?? 0n;
  const insufficient = wei > 0n && wei > myBal;

  async function fundFlow() {
    if (wei <= 0n) {
      return toast.error("Enter an amount above zero");
    }
    if (insufficient) {
      return toast.error("Not enough USDT in your wallet", {
        description: "Use the faucet on the left to mint test USDT, then try again.",
      });
    }
    try {
      if (needsApprove) {
        setStep("approving");
        toast.info("Step 1 / 2 · approving USDT", {
          description: "We approve once for the lifetime of this vault — no more pop-ups.",
        });
        const tx = await writeContractAsync({
          address: USDT,
          abi: MOCK_USDT_ABI,
          functionName: "approve",
          args: [VAULT, 2n ** 256n - 1n],
        });
        await client?.waitForTransactionReceipt({ hash: tx });
        await allowance.refetch();
      }
      setStep("funding");
      toast.info(needsApprove ? "Step 2 / 2 · funding the vault" : "Funding the vault", {
        description: "Public USDT goes in, the encrypted total bumps up — no one sees individual balances.",
      });
      const fundTx = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "fund",
        args: [company.id, wei],
      });
      await client?.waitForTransactionReceipt({ hash: fundTx });
      toast.success(`Vault topped up with ${formatUSDT(wei)} USDT`, {
        description: "Employees can claim against this liquidity right away.",
      });
    } catch (e) {
      toast.error("Funding didn't go through", { description: friendlyError(e) });
    } finally {
      setStep("idle");
    }
  }

  const busy = isPending || step !== "idle";

  return (
    <Card>
      <CardHeader
        title="Top up the vault"
        subtitle="USDT in — encrypted total updates under FHE. Approve once, fund anytime."
        icon={<Coins className="size-4" />}
      />
      <CardBody>
        <div className="grid md:grid-cols-[1fr_auto] gap-3 items-end">
          <FieldRow label="Amount" htmlFor="amt" hint={`You have ${formatUSDT(myBal)} USDT in your wallet.`}>
            <div className="flex items-center gap-2">
              <Input id="amt" value={amount} onChange={(e) => setAmount(e.target.value)} type="number" min="0" placeholder="10000" />
              <span className="text-[13px] text-[var(--text-3)]">USDT</span>
              <FundPresets balance={myBal} onPick={(v) => setAmount(v)} />
            </div>
          </FieldRow>
          <Button
            onClick={fundFlow}
            loading={busy}
            disabled={wei <= 0n || insufficient}
            iconLeft={<Coins className="size-4" />}
          >
            {step === "approving"
              ? "Approving USDT…"
              : step === "funding"
                ? "Funding vault…"
                : needsApprove
                  ? `Approve & fund ${amount || "0"} USDT`
                  : `Fund ${amount || "0"} USDT`}
          </Button>
        </div>
        <div className="mt-2 text-[12px] text-[var(--text-3)] flex flex-wrap items-center gap-x-3 gap-y-1">
          {needsApprove ? (
            <span className="inline-flex items-center gap-1.5">
              <HelpCircle className="size-3" /> First-time setup approves USDT once, then funding is one click.
            </span>
          ) : (
            <Pill tone="success">USDT allowance ready · funding is one click</Pill>
          )}
          {insufficient && <span className="text-[var(--danger)]">Not enough USDT — mint some on the left.</span>}
        </div>

        <div className="mt-5 grid grid-cols-2 md:grid-cols-3 gap-3">
          <Stat label="Available to claim" value={`${formatUSDT(company.publicFunded - company.publicPaid)} USDT`} hint="Liquidity ready for employees" mono />
          <Stat label="Total funded (encrypted)" value={<EncryptedBalance handle={company.fundedTotalHandle} />} hint="Only you can decrypt" tone="amber" />
          <Stat label="Total paid (encrypted)" value={<EncryptedBalance handle={company.paidTotalHandle} />} hint="Only you can decrypt" tone="info" />
        </div>
      </CardBody>
    </Card>
  );
}

function FundPresets({ balance, onPick }: { balance: bigint; onPick: (v: string) => void }) {
  const presets = [1000, 10_000, 50_000];
  return (
    <div className="flex items-center gap-1">
      {presets.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onPick(String(p))}
          className="text-[12px] px-2 py-1 rounded-[6px] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--text-2)] cursor-pointer"
        >
          {p.toLocaleString()}
        </button>
      ))}
      {balance > 0n && (
        <button
          type="button"
          onClick={() => onPick(formatUSDT(balance, 6, 0).replace(/,/g, ""))}
          className="text-[12px] px-2 py-1 rounded-[6px] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--text-2)] cursor-pointer"
          title="Fund with my entire wallet balance"
        >
          Max
        </button>
      )}
    </div>
  );
}

/* ──────────────── Streams table ──────────────── */
function StreamsTable({ companyId, streams, loading, onChanged }: { companyId: bigint; streams: any[]; loading: boolean; onChanged: () => void }) {
  return (
    <Card>
      <CardHeader
        title="Salary streams"
        subtitle={
          streams.length === 0
            ? "No active streams yet."
            : `${streams.length} confidential salary ${streams.length === 1 ? "stream" : "streams"} running`
        }
        icon={<CalendarRange className="size-4" />}
        right={
          <button onClick={onChanged} className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer" title="Refresh from chain">
            <RefreshCw className="size-4" />
          </button>
        }
      />
      <div className="overflow-x-auto">
        {loading ? (
          <div className="p-5 space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
        ) : streams.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<UserPlus className="size-5" />}
              title="No streams yet"
              hint="Add your first employee from the New stream tab — their salary stays encrypted on-chain."
            />
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Yearly salary</th>
                <th>Accrued (encrypted)</th>
                <th>Schedule</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {streams.map((s) => (
                <tr key={s.id.toString()}>
                  <td>
                    <CopyableAddress address={s.employee} chars={4} />
                  </td>
                  <td><EncryptedBalance handle={s.ratePerSecondHandle} format="rate-sec" /></td>
                  <td><EncryptedBalance handle={s.accruedHandle} /></td>
                  <td className="text-[12px] text-[var(--text-3)] leading-snug">
                    <div>Started {relativeTime(s.startTime)}</div>
                    <div>{s.endTime === 0n ? "Runs indefinitely" : `Ends ${relativeTime(s.endTime)}`}</div>
                  </td>
                  <td>
                    {s.cancelled
                      ? <Pill tone="warn">Cancelled</Pill>
                      : Number(s.startTime) * 1000 > Date.now()
                        ? <Pill tone="amber">Pending</Pill>
                        : <Pill tone="success">Active</Pill>}
                  </td>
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
    if (typeof window !== "undefined" && !window.confirm("Cancel this stream? The employee can still claim what's already accrued.")) return;
    try {
      const tx = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "cancelStream",
        args: [streamId],
      });
      await client?.waitForTransactionReceipt({ hash: tx });
      toast.success("Stream cancelled", { description: "Accrual stops now. Employees keep what's already vested." });
      onDone();
    } catch (e) {
      toast.error("Couldn't cancel the stream", { description: friendlyError(e) });
    }
  }
  return <Button size="sm" variant="ghost" onClick={go} loading={isPending} iconLeft={<Trash2 className="size-3.5" />}>Cancel</Button>;
}

/* ──────────────── Create stream ──────────────── */
function CreateStreamForm({ company, onCreated }: { company: CompanyView; onCreated: () => void }) {
  const { address } = useAccount();
  const client = usePublicClient();
  const { writeContractAsync, isPending } = useWriteContract();
  // Pre-fill the employee with the demo employee wallet when env keys are
  // present — keeps the recording flow zero-typing.
  const [employee, setEmployee] = useState<string>(() => DEMO_ROLE_ADDRESSES.employee ?? "");
  const [annual, setAnnual] = useState("60000");
  const [days, setDays] = useState("365");
  const [encrypting, setEncrypting] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!address) return;
    if (!isAddress(employee)) {
      return toast.error("Enter a valid employee wallet", {
        description: "Paste their 0x address or pick from your address book.",
      });
    }
    if (employee.toLowerCase() === address.toLowerCase()) {
      return toast.error("Pick a different wallet", {
        description: "An employee stream needs to go to someone other than the employer.",
      });
    }
    const annualNum = Number(annual);
    if (!isFinite(annualNum) || annualNum <= 0) {
      return toast.error("Set a salary above zero");
    }
    const rate = annualToRate(annualNum);
    if (rate <= 0n) {
      return toast.error("Salary is too low to stream", { description: "It rounds down to zero before going on-chain. Try at least 32 USDT/year." });
    }
    const startTime = BigInt(Math.floor(Date.now() / 1000) + 60); // 1 min in future
    const dur = BigInt(Number(days) * 86400);
    const endTime = dur > 0n ? startTime + dur : 0n;

    try {
      setEncrypting(true);
      toast.info("Encrypting the salary in your browser…", {
        description: "Even the chain won't see this number — only the employee, employer and auditor can ever decrypt it.",
      });
      const enc = await encryptUint64ForContract(VAULT, address as Address, rate);
      setEncrypting(false);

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
      toast.success("Stream is live", {
        description: `Salary starts accruing in ~1 minute. Encrypted on-chain — no one but ${shortAddr(employee, 4)} sees the rate.`,
      });
      onCreated();
    } catch (e) {
      setEncrypting(false);
      toast.error("Couldn't create the stream", { description: friendlyError(e) });
    }
  }

  const rate = annualToRate(Number(annual) || 0);
  const dailyAnnual = (Number(annual) || 0) / 365;
  const annualPayload = rateToAnnual(rate);
  const dur = Number(days) * 86400;

  return (
    <Card>
      <CardHeader
        title="Add an employee"
        subtitle="Their salary is encrypted in your browser before it ever touches the chain."
        icon={<UserPlus className="size-4" />}
      />
      <form onSubmit={submit}>
        <CardBody className="grid md:grid-cols-2 gap-4">
          <FieldRow label="Employee wallet" htmlFor="emp" hint="Where their USDT pays out — they keep custody.">
            <AddressInput
              id="emp"
              value={employee}
              onChange={setEmployee}
              placeholder="0x… employee wallet"
              excludeSelf
              demoRoles={["employee"]}
            />
          </FieldRow>
          <FieldRow label="Annual salary" htmlFor="ann" hint={`≈ ${dailyAnnual.toLocaleString(undefined, { maximumFractionDigits: 2 })} USDT per day`}>
            <div className="flex items-center gap-2">
              <Input id="ann" type="number" min={0} value={annual} onChange={(e) => setAnnual(e.target.value)} />
              <span className="text-[13px] text-[var(--text-3)]">USDT / year</span>
            </div>
          </FieldRow>
          <FieldRow label="Stream length" htmlFor="dur" hint="Pick a fixed term, or leave it open-ended.">
            <div className="flex items-center gap-2">
              <Input id="dur" type="number" min={0} value={days} onChange={(e) => setDays(e.target.value)} className="max-w-[140px]" />
              <span className="text-[13px] text-[var(--text-3)]">days</span>
              <DurationPresets onPick={(d) => setDays(String(d))} />
            </div>
          </FieldRow>
          <FieldRow label="Preview" hint="Only you can see these numbers.">
            <div className="card px-3 py-2.5 text-[13px] flex flex-col gap-1 leading-relaxed">
              <div className="flex justify-between">
                <span className="text-[var(--text-3)]">Salary</span>
                <span className="font-mono">{annualPayload.toLocaleString(undefined, { maximumFractionDigits: 2 })} USDT / year</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-3)]">Per day</span>
                <span className="font-mono">{(annualPayload / 365).toLocaleString(undefined, { maximumFractionDigits: 2 })} USDT</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-3)]">Total over term</span>
                <span className="font-mono">
                  {dur > 0
                    ? `${(annualPayload * dur / (365 * 86400)).toLocaleString(undefined, { maximumFractionDigits: 2 })} USDT`
                    : "open-ended"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-3)]">Visible on-chain</span>
                <span className="text-[var(--text-2)]">Encrypted only · no plaintext</span>
              </div>
            </div>
          </FieldRow>
        </CardBody>
        <div className="px-5 py-3 border-t border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[12px] text-[var(--text-3)] inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5" /> The salary is encrypted in your browser, never sent in plain text.
          </span>
          <Button type="submit" loading={isPending || encrypting} iconRight={<ChevronRight className="size-4" />}>
            {encrypting ? "Encrypting…" : "Encrypt & start stream"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function DurationPresets({ onPick }: { onPick: (days: number) => void }) {
  const presets = [
    { d: 30, label: "1 mo" },
    { d: 90, label: "3 mo" },
    { d: 180, label: "6 mo" },
    { d: 365, label: "1 yr" },
    { d: 0, label: "Open" },
  ];
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {presets.map((p) => (
        <button
          key={p.label}
          type="button"
          onClick={() => onPick(p.d)}
          className="text-[12px] px-2 py-1 rounded-[6px] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--text-2)] cursor-pointer"
        >
          {p.label}
        </button>
      ))}
    </div>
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

    if (rows.length === 0) {
      return toast.error("Nothing to import", { description: "Add at least one row below the header." });
    }
    const invalid = rows.filter(([emp]) => !isAddress(emp));
    if (invalid.length > 0) {
      return toast.error(`${invalid.length} row(s) have invalid wallets`, {
        description: "Fix them and try again — we won't run a partial import.",
      });
    }
    setBusy(true);
    setProgress({ done: 0, total: rows.length });
    let done = 0;
    try {
      for (const [emp, annual, days] of rows) {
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
      toast.success(`Imported ${done} of ${rows.length} streams`, { description: "All salaries encrypted in your browser first — none leaked." });
      onCreated();
    } catch (e) {
      toast.error("Batch import paused", {
        description: `${friendlyError(e)} — ${done}/${rows.length} streams already created.`,
      });
    } finally {
      setBusy(false);
    }
  }

  function loadSample() {
    setCsv(
      "address,annual_usdt,duration_days\n" +
        "0x000000000000000000000000000000000000dEaD,72000,365\n" +
        "0x1111111111111111111111111111111111111111,84000,180\n" +
        "0x2222222222222222222222222222222222222222,120000,0",
    );
  }

  return (
    <Card>
      <CardHeader
        title="Bulk import from CSV"
        subtitle="One row per teammate — perfect for migrating an existing payroll."
        icon={<FileSpreadsheet className="size-4" />}
      />
      <CardBody className="space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="text-[13px]">
            <Label htmlFor="csv">
              Columns: <span className="font-mono text-[12px]">address,annual_usdt,duration_days</span>
            </Label>
            <span className="ml-2 text-[12px] text-[var(--text-3)]">(0 days = open-ended)</span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={loadSample} iconLeft={<Wand2 className="size-3.5" />}>Load sample</Button>
            <Button variant="ghost" size="sm" onClick={() => setCsv("address,annual_usdt,duration_days\n")} iconLeft={<Trash2 className="size-3.5" />}>Clear</Button>
          </div>
        </div>
        <textarea
          id="csv"
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={8}
          className="input font-mono text-[12px]"
        />
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="text-[12px] text-[var(--text-3)]">
            {progress
              ? `Encrypting + signing ${progress.done} / ${progress.total}…`
              : "Each row encrypts locally, then sends one transaction — confirm them in your wallet."}
          </span>
          <Button onClick={importAll} loading={busy}>Encrypt & import all</Button>
        </div>
      </CardBody>
    </Card>
  );
}
