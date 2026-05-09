"use client";

import { useMemo, useState } from "react";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { type Address } from "viem";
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
  Stat,
} from "@/components/ui";
import { ConnectPrompt } from "@/components/connect-prompt";
import { EncryptedBalance } from "@/components/encrypted-balance";
import { CopyableAddress } from "@/components/copyable";
import { NetworkBanner } from "@/components/network-banner";
import { ADDRESSES, PAYROLL_VAULT_ABI, USDT_DECIMALS } from "@/lib/contracts";
import { useStreamsForEmployee, type StreamView } from "@/lib/hooks";
import { publicDecryptHandles } from "@/lib/zama";
import {
  formatUSDT,
  friendlyError,
  isTransientRelayerError,
  relativeTime,
  shortAddr,
} from "@/lib/utils";

const VAULT = ADDRESSES.sepolia.PayrollVault as Address;

export default function EmployeePage() {
  const { address, isConnected } = useAccount();
  const streams = useStreamsForEmployee(address);

  const active = useMemo(() => streams.data.filter((s) => !s.cancelled), [streams.data]);
  const archived = useMemo(() => streams.data.filter((s) => s.cancelled), [streams.data]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
      <Header />
      <NetworkBanner />
      {!isConnected && <ConnectPrompt message="Connect the wallet that should receive your salary." />}
      {isConnected && (
        <div className="space-y-6 mt-8">
          <Card>
            <CardHeader
              title="Your salary streams"
              subtitle={
                <span className="inline-flex items-center gap-1.5 text-[12px]">
                  Routed to
                  <CopyableAddress address={address} chars={4} />
                </span>
              }
              icon={<Wallet className="size-4" />}
              right={
                <button onClick={streams.refresh} className="text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer" title="Refresh from chain">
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
                  title="Nothing to claim yet"
                  hint="Once your employer adds you as a recipient, your encrypted stream shows up here automatically — usually within seconds of their transaction."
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
              <CardHeader
                title="Past streams"
                subtitle="Cancelled streams stay encrypted on-chain forever."
                icon={<Clock className="size-4" />}
              />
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
        Claim what you've earned in one click. We handle the cryptography, you handle the spending. Even the
        public Sepolia chain only sees the moment you choose to settle — never the underlying salary.
      </p>
    </div>
  );
}

/* ──────────────── Stream card ──────────────── */
function StreamCard({ stream, onClaimed, compact }: { stream: StreamView; onClaimed: () => void; compact?: boolean }) {
  const pending = !stream.cancelled && Number(stream.startTime) * 1000 > Date.now();
  return (
    <div className="card overflow-hidden">
      <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-10 rounded-[12px] bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)]">
            <ShieldCheck className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="font-semibold tracking-tight text-[15px]">Salary stream</div>
            <div className="text-[12px] text-[var(--text-3)]">
              from your employer · started {relativeTime(stream.startTime)}
            </div>
          </div>
        </div>
        {stream.cancelled
          ? <Pill tone="warn">Cancelled</Pill>
          : pending
            ? <Pill tone="amber">Starts soon</Pill>
            : <Pill tone="success">Streaming</Pill>}
      </div>
      <div className="px-5 pb-4 grid grid-cols-2 gap-3">
        <Stat
          label="Yearly salary"
          value={<EncryptedBalance handle={stream.ratePerSecondHandle} format="rate-sec" />}
          hint="Only you and your employer can decrypt"
          tone="info"
        />
        <Stat
          label="Available to claim"
          value={<EncryptedBalance handle={stream.accruedHandle} />}
          hint="Updates every time we accrue"
          tone="amber"
        />
        <Stat
          label="Stream window"
          value={
            <span className="text-[14px]">
              {pending ? "Starts" : "Started"} {relativeTime(stream.startTime)}
            </span>
          }
          hint={stream.endTime === 0n ? "Runs indefinitely" : `Ends ${relativeTime(stream.endTime)}`}
        />
        <Stat
          label="Lifetime received"
          value={<EncryptedBalance handle={stream.paidLifetimeHandle} />}
          hint="Sum of all your past claims"
          tone="violet"
        />
      </div>
      {!compact && !stream.cancelled && !pending && <ClaimFlow stream={stream} onDone={onClaimed} />}
      {pending && (
        <div className="border-t border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-[12px] text-[var(--text-3)] flex items-center gap-2">
          <Clock className="size-3.5" /> The first second of accrual lands {relativeTime(stream.startTime)} — the Claim button activates then.
        </div>
      )}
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
      const tx1 = await writeContractAsync({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "requestClaim",
        args: [stream.id],
      });
      await client.waitForTransactionReceipt({ hash: tx1 });
      const freshAccrued: `0x${string}` = await client.readContract({
        address: VAULT,
        abi: PAYROLL_VAULT_ABI,
        functionName: "getEncryptedAccrued",
        args: [stream.id],
      }) as `0x${string}`;

      setStep("decrypt");
      // Relayer occasionally needs an extra beat to catch up after a fresh on-chain
      // mutation — silently retry once before surfacing an error.
      let dec: Awaited<ReturnType<typeof publicDecryptHandles>>;
      try {
        dec = await publicDecryptHandles([freshAccrued]);
      } catch (err) {
        if (!isTransientRelayerError(err)) throw err;
        await new Promise((r) => setTimeout(r, 1500));
        dec = await publicDecryptHandles([freshAccrued]);
      }
      const value = dec.clearValues[freshAccrued as string];
      const cleartext = typeof value === "bigint" ? value : BigInt(value as string);
      if (cleartext === 0n) {
        toast.info("Nothing has accrued yet", {
          description: "Give it a few more seconds and try again.",
        });
        setStep("idle");
        return;
      }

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
        description: "USDT is in your wallet. Future earnings keep streaming, encrypted.",
      });
      onDone();
    } catch (e) {
      const msg = friendlyError(e);
      setError(msg);
      toast.error("Claim didn't go through", { description: msg });
      setStep("idle");
    }
  }

  return (
    <div className="border-t border-[var(--border)] bg-[var(--surface)] px-5 py-4">
      {step === "idle" && (
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="text-[13px] text-[var(--text-2)] leading-relaxed max-w-md">
            One tap claims everything you've earned so far. We'll show you the exact amount before sending it
            to your wallet.
          </div>
          <Button onClick={startClaim} variant="accent" iconRight={<ChevronRight className="size-4" />}>
            <Coins className="size-4" /> Claim now
          </Button>
        </div>
      )}
      {(step === "request" || step === "decrypt" || step === "finalize") && (
        <div className="space-y-2">
          <div className="flex items-center gap-3 flex-wrap">
            <ProgressDot active={step === "request"} done={step !== "request"} label="Snapshot what you've earned" />
            <Connector />
            <ProgressDot active={step === "decrypt"} done={step === "finalize"} label="Reveal it just to the vault" />
            <Connector />
            <ProgressDot active={step === "finalize"} done={false} label="Send the USDT to you" />
          </div>
          <div className="text-[12px] text-[var(--text-3)]">
            Two wallet signatures total — confirm in your wallet when prompted. We never see the cleartext.
          </div>
        </div>
      )}
      {step === "done" && claimedAmount !== null && (
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="text-[13px] text-[var(--success)] flex items-center gap-2">
            <CheckCircle2 className="size-4" />
            <span>
              Sent <span className="font-mono">{formatUSDT(claimedAmount, USDT_DECIMALS, 4)}</span> USDT to your wallet.
            </span>
          </div>
          <Button onClick={() => setStep("idle")} variant="ghost" size="sm">Claim again later</Button>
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
        done ? "bg-[var(--success)]" : active ? "bg-[var(--primary)] animate-pulse" : "bg-[var(--surface-3)] border border-[var(--border-strong)]"
      }`} />
      <span className={`text-[12px] ${active ? "text-[var(--text-1)]" : "text-[var(--text-3)]"}`}>{label}</span>
    </div>
  );
}
function Connector() {
  return <span className="h-px flex-1 bg-[var(--border-strong)] min-w-4" />;
}
