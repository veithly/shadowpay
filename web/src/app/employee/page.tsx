"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { type Address, decodeEventLog } from "viem";
import { toast } from "sonner";
import {
  Wallet,
  RefreshCw,
  ShieldCheck,
  Lock,
  Coins,
  ChevronRight,
  Clock,
  AlertCircle,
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
import { ADDRESSES, PAYROLL_VAULT_ABI, USDT_DECIMALS } from "@/lib/contracts";
import { useStreamsForEmployee, type StreamView } from "@/lib/hooks";
import { publicDecryptHandles } from "@/lib/zama";
import { fmtTime, formatUSDT, shortAddr } from "@/lib/utils";

const VAULT = ADDRESSES.sepolia.PayrollVault as Address;

export default function EmployeePage() {
  const { address, isConnected } = useAccount();
  const streams = useStreamsForEmployee(address);

  const active = useMemo(() => streams.data.filter((s) => !s.cancelled), [streams.data]);
  const archived = useMemo(() => streams.data.filter((s) => s.cancelled), [streams.data]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
      <Header />
      {!isConnected && <ConnectPrompt message="Connect the wallet that receives your salary." />}
      {isConnected && (
        <div className="space-y-6 mt-8">
          <Card>
            <CardHeader
              title="Active streams"
              subtitle={`${active.length} encrypted stream${active.length === 1 ? "" : "s"} routed to ${shortAddr(address)}`}
              icon={<Wallet className="size-4" />}
              right={
                <button onClick={streams.refresh} className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer">
                  <RefreshCw className="size-4" />
                </button>
              }
            />
            <CardBody>
              {streams.loading ? (
                <div className="space-y-3"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
              ) : active.length === 0 ? (
                <EmptyState
                  icon={<Lock className="size-5" />}
                  title="No active streams for this wallet"
                  hint="Ask your employer to create an encrypted stream targeting your address. New streams appear here within seconds."
                />
              ) : (
                <div className="grid lg:grid-cols-2 gap-4">
                  {active.map((s) => <StreamCard key={s.id.toString()} stream={s} onClaimed={() => streams.refresh()} />)}
                </div>
              )}
            </CardBody>
          </Card>

          {archived.length > 0 && (
            <Card>
              <CardHeader title="Cancelled streams" subtitle="History never leaves the chain — but stays encrypted." icon={<Clock className="size-4" />} />
              <CardBody>
                <div className="grid lg:grid-cols-2 gap-4">
                  {archived.map((s) => <StreamCard key={s.id.toString()} stream={s} onClaimed={() => streams.refresh()} compact />)}
                </div>
              </CardBody>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function Header() {
  return (
    <div className="mb-2">
      <Pill tone="info" className="mb-3"><Wallet className="size-3" /> Employee portal</Pill>
      <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">Your salary, your eyes only.</h1>
      <p className="mt-2 text-[var(--text-2)] max-w-2xl">
        Decrypt your accrued balance locally with one signature. Claim anytime — the public chain only sees the
        per-claim USDT amount at the moment of settlement.
      </p>
    </div>
  );
}

/* ──────────────── Stream card ──────────────── */
function StreamCard({ stream, onClaimed, compact }: { stream: StreamView; onClaimed: () => void; compact?: boolean }) {
  return (
    <div className="card overflow-hidden">
      <div className="px-5 pt-5 pb-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-[10px] bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-[var(--primary)]">
            <ShieldCheck className="size-4" />
          </div>
          <div>
            <div className="font-semibold tracking-tight text-[15px]">Stream #{stream.id.toString()}</div>
            <div className="text-[12px] text-[var(--text-3)] font-mono">company id {stream.companyId.toString()}</div>
          </div>
        </div>
        {stream.cancelled ? <Pill tone="warn">Cancelled</Pill> : <Pill tone="success">Streaming</Pill>}
      </div>
      <div className="px-5 pb-4 grid grid-cols-2 gap-3">
        <Stat label="Encrypted rate" value={<EncryptedBalance handle={stream.ratePerSecondHandle} format="rate-sec" />} hint="ACL: only you + employer" tone="info" />
        <Stat label="Encrypted accrued" value={<EncryptedBalance handle={stream.accruedHandle} />} hint="Refreshed on every accrual / claim" tone="amber" />
        <Stat label="Stream window" value={<span className="text-[14px] font-mono">{fmtTime(stream.startTime)}</span>} hint={stream.endTime === 0n ? "open-ended" : `ends ${fmtTime(stream.endTime)}`} />
        <Stat label="Encrypted lifetime paid" value={<EncryptedBalance handle={stream.paidLifetimeHandle} />} hint="Sum of all your past claims" tone="violet" />
      </div>
      {!compact && !stream.cancelled && <ClaimFlow stream={stream} onDone={onClaimed} />}
    </div>
  );
}

/* ──────────────── Claim flow ──────────────── */
type ClaimStep = "idle" | "request" | "decrypt" | "finalize" | "done";

function ClaimFlow({ stream, onDone }: { stream: StreamView; onDone: () => void }) {
  const { writeContractAsync } = useWriteContract();
  const client = usePublicClient();
  const [step, setStep] = useState<ClaimStep>("idle");
  const [error, setError] = useState<string | null>(null);
  const [claimedAmount, setClaimedAmount] = useState<bigint | null>(null);

  async function startClaim() {
    if (!client) return;
    setError(null);
    setStep("request");
    try {
      // 1) requestClaim — accrues + makes accrued publicly decryptable.
      const tx1 = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "requestClaim",
        args: [stream.id],
      });
      const rcpt1 = await client.waitForTransactionReceipt({ hash: tx1 });
      // Pull the new accrued handle out of contract state for accuracy.
      const freshAccrued: `0x${string}` = await client.readContract({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "getEncryptedAccrued",
        args: [stream.id],
      }) as `0x${string}`;

      // 2) public-decrypt via Zama relayer.
      setStep("decrypt");
      const dec = await publicDecryptHandles([freshAccrued]);
      const value = dec.clearValues[freshAccrued as string];
      const cleartext = typeof value === "bigint" ? value : BigInt(value as string);
      if (cleartext === 0n) {
        toast.info("Nothing accrued yet — try again in a moment.");
        setStep("idle");
        return;
      }

      // 3) finalize — settle USDT + bookkeeping under FHE.
      setStep("finalize");
      const tx2 = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "finalizeClaim",
        args: [stream.id, cleartext, dec.decryptionProof],
      });
      await client.waitForTransactionReceipt({ hash: tx2 });
      setClaimedAmount(cleartext);
      setStep("done");
      toast.success(`Claimed ${formatUSDT(cleartext, USDT_DECIMALS, 4)} USDT`, {
        description: `Vault transferred funds. Encrypted bookkeeping updated.`,
      });
      onDone();
    } catch (e: any) {
      const msg = e?.shortMessage || e?.message || "Claim failed.";
      setError(msg);
      toast.error("Claim failed", { description: msg });
      setStep("idle");
    }
  }

  return (
    <div className="border-t border-white/[0.06] bg-white/[0.02] px-5 py-4">
      {step === "idle" && (
        <div className="flex items-center justify-between gap-4">
          <div className="text-[13px] text-[var(--text-2)] leading-relaxed">
            <span className="font-semibold text-[var(--text-1)]">Claim</span> runs the 3-step Zama public-decrypt
            flow: <span className="font-mono text-[12px]">requestClaim → publicDecrypt → finalizeClaim</span>.
            Vault will transfer your accrued USDT.
          </div>
          <Button onClick={startClaim} variant="accent" iconRight={<ChevronRight className="size-4" />}>
            <Coins className="size-4" /> Claim now
          </Button>
        </div>
      )}
      {(step === "request" || step === "decrypt" || step === "finalize") && (
        <div className="flex items-center gap-3">
          <ProgressDot active={step === "request"} done={step !== "request"} label="On-chain accrue" />
          <Connector />
          <ProgressDot active={step === "decrypt"} done={step === "finalize"} label="Public decrypt" />
          <Connector />
          <ProgressDot active={step === "finalize"} done={false} label="Settle USDT" />
        </div>
      )}
      {step === "done" && claimedAmount !== null && (
        <div className="flex items-center justify-between gap-4">
          <div className="text-[13px] text-[var(--success)]">
            ✓ Claimed <span className="font-mono">{formatUSDT(claimedAmount, USDT_DECIMALS, 4)}</span> USDT.
            Future accrual continues encrypted.
          </div>
          <Button onClick={() => setStep("idle")} variant="ghost" size="sm">Claim again</Button>
        </div>
      )}
      {error && (
        <div className="mt-3 text-[12px] text-[var(--danger)] flex items-center gap-1.5">
          <AlertCircle className="size-3.5" /> {error}
        </div>
      )}
    </div>
  );
}

function ProgressDot({ active, done, label }: { active: boolean; done: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`size-3 rounded-full transition-all ${
        done ? "bg-[var(--success)]" : active ? "bg-[var(--primary)] animate-pulse" : "bg-white/[0.1]"
      }`} />
      <span className={`text-[12px] ${active ? "text-[var(--text-1)]" : "text-[var(--text-3)]"}`}>{label}</span>
    </div>
  );
}
function Connector() {
  return <span className="h-px flex-1 bg-white/[0.08]" />;
}
