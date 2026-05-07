"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import type { Address } from "viem";
import { toast } from "sonner";
import {
  FileSearch,
  RefreshCw,
  Building2,
  ShieldCheck,
  Clock,
  AlertCircle,
  Lock,
  Unlock,
  ChevronRight,
} from "lucide-react";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Pill,
  Skeleton,
  Stat,
} from "@/components/ui";
import { ConnectPrompt } from "@/components/connect-prompt";
import { EncryptedBalance } from "@/components/encrypted-balance";
import { ADDRESSES, PAYROLL_VAULT_ABI } from "@/lib/contracts";
import {
  useCompaniesForAuditor,
  usePeriodUnlocks,
  useStreamsForCompany,
  type CompanyView,
} from "@/lib/hooks";
import { fmtTime, shortAddr } from "@/lib/utils";

const VAULT = ADDRESSES.sepolia.PayrollVault as Address;

export default function AuditorPage() {
  const { address, isConnected } = useAccount();
  const companies = useCompaniesForAuditor(address);
  const [selectedId, setSelectedId] = useState<bigint | null>(null);

  useEffect(() => {
    if (!selectedId && companies.data.length > 0) setSelectedId(companies.data[0].id);
  }, [companies.data, selectedId]);

  const selected = useMemo(
    () => companies.data.find((c) => c.id === selectedId),
    [companies.data, selectedId],
  );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <Header />
      {!isConnected && <ConnectPrompt message="Connect the auditor wallet to view assigned companies." />}
      {isConnected && (
        <div className="grid lg:grid-cols-[280px_1fr] gap-6 mt-8">
          <Card>
            <CardHeader
              title="Assigned companies"
              subtitle={`${companies.data.length} tenant${companies.data.length === 1 ? "" : "s"} delegated`}
              icon={<FileSearch className="size-4" />}
              right={<button onClick={companies.refresh} className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer"><RefreshCw className="size-4" /></button>}
            />
            <div className="px-3 pb-3 pt-2 space-y-1">
              {companies.loading && <Skeleton className="h-12" />}
              {!companies.loading && companies.data.length === 0 && (
                <div className="text-[13px] text-[var(--text-3)] px-2 py-3">
                  No companies have assigned this address as auditor yet.
                </div>
              )}
              {companies.data.map((c) => (
                <button
                  key={c.id.toString()}
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-left cursor-pointer transition-colors ${
                    selectedId === c.id ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium truncate">{c.name || `Company #${c.id}`}</div>
                    <div className="text-[11px] text-[var(--text-3)] font-mono truncate">id {c.id.toString()} · owner {shortAddr(c.owner)}</div>
                  </div>
                  <ChevronRight className={`size-4 ${selectedId === c.id ? "text-[var(--primary)]" : "text-[var(--text-3)]"}`} />
                </button>
              ))}
            </div>
          </Card>

          <div className="space-y-6 min-w-0">
            {selected ? (
              <CompanyAuditView company={selected} />
            ) : (
              <EmptyState icon={<Building2 className="size-5" />} title="Pick a company on the left." />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Header() {
  return (
    <div className="mb-2">
      <Pill tone="violet" className="mb-3"><FileSearch className="size-3" /> Auditor view</Pill>
      <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">Compliance without surveillance.</h1>
      <p className="mt-2 text-[var(--text-2)] max-w-2xl">
        Once an audit period closes and the configured delay elapses, you may unlock that period&rsquo;s encrypted
        aggregates. Earlier and later periods stay sealed forever.
      </p>
    </div>
  );
}

/* ──────────────── Company audit view ──────────────── */
function CompanyAuditView({ company }: { company: CompanyView }) {
  const streams = useStreamsForCompany(company.id);
  const unlocks = usePeriodUnlocks(company.id);
  const periodLengthSec = Number(company.periodLength);
  const auditDelaySec = Number(company.auditDelay);
  const now = Math.floor(Date.now() / 1000);
  const currentPeriod = periodLengthSec > 0 ? Math.floor((now - Number(company.genesis)) / periodLengthSec) : 0;

  // Build a window of last 8 closed periods + the current one.
  const periods = useMemo(() => {
    const arr: { id: number; start: number; end: number; unlocksAt: number; closed: boolean; unlockable: boolean }[] = [];
    const start0 = Number(company.genesis);
    const startId = Math.max(0, currentPeriod - 7);
    for (let i = startId; i <= currentPeriod; i++) {
      const start = start0 + i * periodLengthSec;
      const end = start + periodLengthSec;
      const unlocksAt = end + auditDelaySec;
      const closed = i < currentPeriod;
      arr.push({ id: i, start, end, unlocksAt, closed, unlockable: closed && now >= unlocksAt });
    }
    return arr.reverse();
  }, [company.genesis, periodLengthSec, auditDelaySec, currentPeriod, now]);

  const unlockedSet = useMemo(() => new Set(unlocks.data.map((u) => u.periodId.toString())), [unlocks.data]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-3">
              <span>{company.name || `Company #${company.id}`}</span>
              <Pill tone="info">period {periodLengthSec / 86400}d · delay {auditDelaySec / 86400}d</Pill>
            </div>
          }
          subtitle={
            <span className="font-mono text-[12px]">
              owner {shortAddr(company.owner, 6)} · auditor {shortAddr(company.auditor, 6)} · genesis {fmtTime(company.genesis)}
            </span>
          }
          icon={<ShieldCheck className="size-4" />}
        />
        <CardBody>
          <div className="text-[13px] text-[var(--text-2)] mb-4 leading-relaxed">
            You can <span className="font-medium text-[var(--text-1)]">unlock</span> a closed period to grant
            yourself permanent ACL on its encrypted aggregates. Decryption then happens locally with one
            EIP-712 signature.
          </div>

          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Window</th>
                  <th>Unlocks at</th>
                  <th>Status</th>
                  <th>Encrypted total paid</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {periods.map((p) => {
                  const unlocked = unlockedSet.has(p.id.toString());
                  return (
                    <PeriodRow
                      key={p.id}
                      company={company}
                      streams={streams.data}
                      period={p}
                      unlocked={unlocked}
                      onUnlocked={() => { unlocks.refresh(); streams.refresh(); }}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Per-stream period totals (after unlock)" subtitle="Issue individual W-2 / 1099-style statements without seeing live payroll." icon={<FileSearch className="size-4" />} />
        <CardBody>
          {streams.loading ? <Skeleton className="h-24" /> : streams.data.length === 0 ? (
            <EmptyState icon={<Lock className="size-5" />} title="No streams in this company yet." />
          ) : (
            <div className="text-[13px] text-[var(--text-3)]">
              Click <span className="font-medium text-[var(--text-1)]">Unlock</span> on a closed period to populate
              per-stream cleartext below. Each row is permanent for this auditor.
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

/* ──────────────── Period row ──────────────── */
function PeriodRow({
  company,
  streams,
  period,
  unlocked,
  onUnlocked,
}: {
  company: CompanyView;
  streams: any[];
  period: { id: number; start: number; end: number; unlocksAt: number; closed: boolean; unlockable: boolean };
  unlocked: boolean;
  onUnlocked: () => void;
}) {
  const client = usePublicClient();
  const { writeContractAsync, isPending } = useWriteContract();
  const [periodHandle, setPeriodHandle] = useState<`0x${string}` | null>(null);

  // Once we know it's unlocked (or just always for closed periods), fetch the
  // periodPaid handle so the UI can render the encrypted-balance chip.
  useEffect(() => {
    if (!client || (!unlocked && !period.closed)) return;
    let cancelled = false;
    (async () => {
      try {
        const h: `0x${string}` = await client.readContract({
          address: VAULT,
          abi: PAYROLL_VAULT_ABI,
          functionName: "periodPaid",
          args: [company.id, BigInt(period.id)],
        }) as `0x${string}`;
        if (!cancelled) setPeriodHandle(h);
      } catch {
        // ignore — handle just doesn't exist yet (period had no claims)
      }
    })();
    return () => { cancelled = true; };
  }, [client, unlocked, period.closed, company.id, period.id]);

  async function unlock() {
    try {
      const streamIds = streams.map((s) => s.id);
      const tx = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "unlockForAudit",
        args: [company.id, BigInt(period.id), streamIds],
      });
      await client?.waitForTransactionReceipt({ hash: tx });
      toast.success(`Period ${period.id} unlocked`, { description: "ACL granted on period + per-stream totals." });
      onUnlocked();
    } catch (e: any) {
      toast.error("Unlock failed", { description: e?.shortMessage || e?.message });
    }
  }

  const status = unlocked ? (
    <Pill tone="success"><Unlock className="size-3" /> Unlocked</Pill>
  ) : period.unlockable ? (
    <Pill tone="amber"><Clock className="size-3" /> Unlockable now</Pill>
  ) : period.closed ? (
    <Pill tone="info"><Clock className="size-3" /> Awaiting delay</Pill>
  ) : (
    <Pill><Clock className="size-3" /> Current period</Pill>
  );

  return (
    <tr>
      <td className="font-mono text-[var(--text-2)]">#{period.id}</td>
      <td className="text-[12px] text-[var(--text-3)]">
        {fmtTime(period.start)}<br />→ {fmtTime(period.end)}
      </td>
      <td className="text-[12px] font-mono">{fmtTime(period.unlocksAt)}</td>
      <td>{status}</td>
      <td>
        {unlocked && periodHandle ? (
          <EncryptedBalance handle={periodHandle} />
        ) : period.closed && periodHandle ? (
          <span className="text-[12px] text-[var(--text-3)] font-mono">handle ready · unlock to decrypt</span>
        ) : (
          <span className="text-[12px] text-[var(--text-3)]">—</span>
        )}
      </td>
      <td>
        {unlocked ? (
          <Pill tone="success">Done</Pill>
        ) : period.unlockable ? (
          <Button size="sm" variant="accent" onClick={unlock} loading={isPending} iconLeft={<Unlock className="size-3.5" />}>
            Unlock
          </Button>
        ) : period.closed ? (
          <span className="text-[12px] text-[var(--text-3)] flex items-center gap-1">
            <AlertCircle className="size-3" /> waiting
          </span>
        ) : null}
      </td>
    </tr>
  );
}
