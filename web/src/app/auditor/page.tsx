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
  CheckCircle2,
} from "lucide-react";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Pill,
  Skeleton,
} from "@/components/ui";
import { ConnectPrompt } from "@/components/connect-prompt";
import { EncryptedBalance } from "@/components/encrypted-balance";
import { CopyableAddress } from "@/components/copyable";
import { NetworkBanner } from "@/components/network-banner";
import { ADDRESSES, PAYROLL_VAULT_ABI } from "@/lib/contracts";
import {
  useCompaniesForAuditor,
  usePeriodUnlocks,
  useStreamsForCompany,
  type CompanyView,
} from "@/lib/hooks";
import { friendlyError, humanDuration, relativeTime } from "@/lib/utils";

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
      <NetworkBanner />
      {!isConnected && <ConnectPrompt message="Connect the auditor wallet to view your assigned companies." />}
      {isConnected && (
        <div className="grid lg:grid-cols-[280px_1fr] gap-6 mt-8">
          <Card>
            <CardHeader
              title="Assigned companies"
              subtitle={
                companies.data.length === 0
                  ? "Nothing delegated yet"
                  : `${companies.data.length} company${companies.data.length === 1 ? "" : "s"} delegated to you`
              }
              icon={<FileSearch className="size-4" />}
              right={
                <button onClick={companies.refresh} className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer" title="Refresh from chain">
                  <RefreshCw className="size-4" />
                </button>
              }
            />
            <div className="px-3 pb-3 pt-2 space-y-1">
              {companies.loading && <Skeleton className="h-12" />}
              {!companies.loading && companies.data.length === 0 && (
                <div className="text-[13px] text-[var(--text-3)] px-2 py-3 leading-relaxed">
                  No companies have assigned this address as auditor yet. Ask the employer to add your wallet
                  when they create their company.
                </div>
              )}
              {companies.data.map((c) => (
                <button
                  key={c.id.toString()}
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-left cursor-pointer transition-colors ${
                    selectedId === c.id ? "bg-[var(--surface-3)] shadow-[var(--shadow-sm)]" : "hover:bg-[var(--surface-2)]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium truncate">{c.name || `Company #${c.id}`}</div>
                    <div className="text-[11px] text-[var(--text-3)] truncate">
                      run by {c.owner.slice(0, 6)}…{c.owner.slice(-4)}
                    </div>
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
              <EmptyState
                icon={<Building2 className="size-5" />}
                title="Pick a company on the left"
                hint="Each tenant exposes its own audit timeline. Decryption is granular — by period, never live."
              />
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
        Once a reporting period closes and its delay elapses, you can unlock the totals for that period only —
        with one wallet signature. Past unlocks stay yours; future periods stay sealed.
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
  const unlockableCount = periods.filter((p) => p.unlockable && !unlockedSet.has(p.id.toString())).length;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-3 flex-wrap">
              <span>{company.name || `Company #${company.id}`}</span>
              <Pill tone="info">Period {humanDuration(company.periodLength)}</Pill>
              <Pill tone="amber">Audit delay {humanDuration(company.auditDelay)}</Pill>
            </div>
          }
          subtitle={
            <span className="text-[12px] inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--text-2)]">
              <span className="text-[var(--text-3)]">Owner</span>
              <CopyableAddress address={company.owner} chars={4} />
              <span className="text-[var(--text-3)]">·</span>
              <span>Streaming since {relativeTime(company.genesis)}</span>
            </span>
          }
          icon={<ShieldCheck className="size-4" />}
        />
        <CardBody>
          {unlockableCount > 0 ? (
            <div className="text-[13px] mb-4 px-3.5 py-2.5 rounded-[10px] bg-[color-mix(in_srgb,var(--accent)_8%,var(--surface))] border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] text-[var(--text-1)] flex items-center gap-2">
              <Unlock className="size-4 text-[var(--accent-deep)]" />
              <span>
                {unlockableCount} period{unlockableCount === 1 ? "" : "s"} ready to unlock — one wallet signature each.
              </span>
            </div>
          ) : (
            <div className="text-[13px] text-[var(--text-2)] mb-4 leading-relaxed">
              You can unlock a closed period below. Each unlock is one wallet signature and grants permanent
              read access to that period&rsquo;s totals — never to live payroll.
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Window</th>
                  <th>When unlockable</th>
                  <th>Status</th>
                  <th>Total paid (USDT)</th>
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
        <CardHeader
          title="Per-employee totals"
          subtitle="Issue W-2 / 1099-style statements without ever seeing live salaries."
          icon={<FileSearch className="size-4" />}
        />
        <CardBody>
          {streams.loading ? (
            <Skeleton className="h-24" />
          ) : streams.data.length === 0 ? (
            <EmptyState icon={<Lock className="size-5" />} title="No employees on this tenant yet." />
          ) : (
            <div className="text-[13px] text-[var(--text-2)] leading-relaxed">
              Once you unlock a period above, per-employee totals become decryptable from your wallet for that
              window only. ShadowPay never reveals live salaries — only what was actually paid out.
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
        // handle doesn't exist yet — silently ignore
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
      toast.success(`Period ${period.id} unlocked`, { description: "You can now decrypt this period's totals from any of your devices." });
      onUnlocked();
    } catch (e) {
      toast.error("Couldn't unlock the period", { description: friendlyError(e) });
    }
  }

  const status = unlocked ? (
    <Pill tone="success"><Unlock className="size-3" /> Unlocked</Pill>
  ) : period.unlockable ? (
    <Pill tone="amber"><Clock className="size-3" /> Ready to unlock</Pill>
  ) : period.closed ? (
    <Pill tone="info"><Clock className="size-3" /> Waiting on audit delay</Pill>
  ) : (
    <Pill><Clock className="size-3" /> In progress</Pill>
  );

  const unlockTimeLabel = period.unlockable
    ? "available now"
    : relativeTime(period.unlocksAt);

  return (
    <tr>
      <td className="font-medium text-[var(--text-1)]">#{period.id}</td>
      <td className="text-[12px] text-[var(--text-3)] leading-snug">
        <div>{relativeTime(period.start)}</div>
        <div>→ {period.closed ? relativeTime(period.end) : `ends ${relativeTime(period.end)}`}</div>
      </td>
      <td className="text-[12px] text-[var(--text-2)]">
        {unlockTimeLabel}
      </td>
      <td>{status}</td>
      <td>
        {unlocked && periodHandle ? (
          <EncryptedBalance handle={periodHandle} />
        ) : period.closed && periodHandle ? (
          <span className="text-[12px] text-[var(--text-3)]">unlock to reveal</span>
        ) : (
          <span className="text-[12px] text-[var(--text-3)]">—</span>
        )}
      </td>
      <td>
        {unlocked ? (
          <span className="inline-flex items-center gap-1 text-[12px] text-[var(--success)]">
            <CheckCircle2 className="size-3.5" /> Decryptable
          </span>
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
