"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { parseAbiItem, type Address } from "viem";
import { ADDRESSES, PAYROLL_VAULT_ABI } from "./contracts";

/* ────────────────────────────────────────────────────────────────────
   Event-log helpers — Sepolia is light enough to do a single
   `getLogs({ fromBlock: deployBlock })` per query. We cache results
   in module-level memory to avoid re-fetching across remounts.
   ──────────────────────────────────────────────────────────────────── */

const COMPANY_CREATED_EVENT = parseAbiItem(
  "event CompanyCreated(uint256 indexed companyId, address indexed owner, string name)",
);
const STREAM_CREATED_EVENT = parseAbiItem(
  "event StreamCreated(uint256 indexed streamId, uint256 indexed companyId, address indexed employee, uint64 startTime, uint64 endTime)",
);
const STREAM_CANCELLED_EVENT = parseAbiItem(
  "event StreamCancelled(uint256 indexed streamId)",
);
const PERIOD_UNLOCKED_EVENT = parseAbiItem(
  "event PeriodUnlocked(uint256 indexed companyId, uint64 indexed periodId, address indexed auditor)",
);

const VAULT = ADDRESSES.sepolia.PayrollVault;
// Sepolia block at PayrollVault deploy (~10_807_564). We start a few hundred
// blocks earlier to be safe across redeploys. Using a tight window keeps the
// `getLogs` scan to a handful of RPC calls instead of ~165 on public nodes,
// which is the difference between "instant" and "30 second blank screen".
const FROM_BLOCK = 10_800_000n;
// publicnode and most free Sepolia RPCs cap eth_getLogs ranges at 50_000.
// We chunk client-side and fall back to halving the range on errors.
const LOG_CHUNK = 20_000n;
const MAX_RETRIES = 3;

async function safeGetLogs(
  client: any,
  params: any,
  attempt = 0,
): Promise<any[]> {
  try {
    return await client.getLogs(params);
  } catch (e) {
    const span = (params.toBlock as bigint) - (params.fromBlock as bigint);
    if (span <= 1_000n || attempt >= MAX_RETRIES) {
      // Surface the error to caller; we'll absorb it at the hook level.
      throw e;
    }
    const mid = params.fromBlock + span / 2n;
    const a = await safeGetLogs(client, { ...params, toBlock: mid }, attempt + 1);
    const b = await safeGetLogs(
      client,
      { ...params, fromBlock: mid + 1n },
      attempt + 1,
    );
    return [...a, ...b];
  }
}

async function getLogsChunked(
  client: any,
  params: { address: Address; event: any; args?: any },
): Promise<any[]> {
  let latest: bigint;
  try {
    latest = await client.getBlockNumber();
  } catch {
    return [];
  }
  const out: any[] = [];
  let from = FROM_BLOCK;
  while (from <= latest) {
    const to = from + LOG_CHUNK - 1n > latest ? latest : from + LOG_CHUNK - 1n;
    try {
      const chunk = await safeGetLogs(client, {
        address: params.address,
        event: params.event,
        args: params.args,
        fromBlock: from,
        toBlock: to,
      });
      out.push(...chunk);
    } catch (e) {
      // Skip this chunk — better to render partial data than to crash the page.
      if (process.env.NODE_ENV !== "production") {
        console.warn("[hooks] getLogs chunk failed", from, "→", to, e);
      }
    }
    from = to + 1n;
  }
  return out;
}

export type CompanyView = {
  id: bigint;
  name: string;
  owner: Address;
  auditor: Address;
  auditDelay: bigint;
  periodLength: bigint;
  genesis: bigint;
  paused: boolean;
  fundedTotalHandle: `0x${string}`;
  committedTotalHandle: `0x${string}`;
  paidTotalHandle: `0x${string}`;
  publicFunded: bigint;
  publicPaid: bigint;
};

export type StreamView = {
  id: bigint;
  companyId: bigint;
  employee: Address;
  startTime: bigint;
  endTime: bigint;
  lastAccrual: bigint;
  cancelled: boolean;
  ratePerSecondHandle: `0x${string}`;
  accruedHandle: `0x${string}`;
  paidLifetimeHandle: `0x${string}`;
};

export function useAllCompanies() {
  const client = usePublicClient();
  const [data, setData] = useState<CompanyView[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const logs = await getLogsChunked(client, {
          address: VAULT,
          event: COMPANY_CREATED_EVENT,
        });
        const ids = logs.map((l) => l.args.companyId!).filter((x) => x !== undefined);
        const companies = await Promise.all(
          ids.map(async (id) => {
            try {
              const c: any = await client.readContract({
                address: VAULT,
                abi: PAYROLL_VAULT_ABI,
                functionName: "getCompany",
                args: [id],
              });
              return {
                id,
                name: c.name as string,
                owner: c.owner as Address,
                auditor: c.auditor as Address,
                auditDelay: c.auditDelay as bigint,
                periodLength: c.periodLength as bigint,
                genesis: c.genesis as bigint,
                paused: c.paused as boolean,
                fundedTotalHandle: c.fundedTotal as `0x${string}`,
                committedTotalHandle: c.committedTotal as `0x${string}`,
                paidTotalHandle: c.paidTotal as `0x${string}`,
                publicFunded: c.publicFunded as bigint,
                publicPaid: c.publicPaid as bigint,
              } as CompanyView;
            } catch {
              return null;
            }
          }),
        );
        const filtered = companies.filter((c): c is CompanyView => c !== null);
        if (!cancelled) setData(filtered);
      } catch (e) {
        if (process.env.NODE_ENV !== "production") console.warn("[hooks] useAllCompanies", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, refreshKey]);

  return { data, loading, refresh: () => setRefreshKey((x) => x + 1) };
}

export function useCompaniesForOwner(owner?: Address) {
  const all = useAllCompanies();
  const filtered = useMemo(
    () => (owner ? all.data.filter((c) => c.owner.toLowerCase() === owner.toLowerCase()) : []),
    [all.data, owner],
  );
  return { ...all, data: filtered };
}

export function useCompaniesForAuditor(auditor?: Address) {
  const all = useAllCompanies();
  const filtered = useMemo(
    () => (auditor ? all.data.filter((c) => c.auditor.toLowerCase() === auditor.toLowerCase()) : []),
    [all.data, auditor],
  );
  return { ...all, data: filtered };
}

export function useStreamsForEmployee(employee?: Address) {
  const client = usePublicClient();
  const [data, setData] = useState<StreamView[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!client || !employee) {
      setData([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const logs = await getLogsChunked(client, {
          address: VAULT,
          event: STREAM_CREATED_EVENT,
          args: { employee },
        });
        const ids = logs.map((l) => l.args.streamId!).filter((x) => x !== undefined);
        const streams = await Promise.all(
          ids.map(async (id) => {
            try {
              return await fetchStream(client, id);
            } catch {
              return null;
            }
          }),
        );
        const filtered = streams.filter((s): s is StreamView => s !== null);
        if (!cancelled) setData(filtered);
      } catch (e) {
        if (process.env.NODE_ENV !== "production") console.warn("[hooks] useStreamsForEmployee", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, employee, refreshKey]);

  return { data, loading, refresh: () => setRefreshKey((x) => x + 1) };
}

export function useStreamsForCompany(companyId?: bigint) {
  const client = usePublicClient();
  const [data, setData] = useState<StreamView[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!client || companyId === undefined) {
      setData([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const logs = await getLogsChunked(client, {
          address: VAULT,
          event: STREAM_CREATED_EVENT,
          args: { companyId },
        });
        const ids = logs.map((l) => l.args.streamId!).filter((x) => x !== undefined);
        const streams = await Promise.all(
          ids.map(async (id) => {
            try {
              return await fetchStream(client, id);
            } catch {
              return null;
            }
          }),
        );
        const filtered = streams.filter((s): s is StreamView => s !== null);
        if (!cancelled) setData(filtered);
      } catch (e) {
        if (process.env.NODE_ENV !== "production") console.warn("[hooks] useStreamsForCompany", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, companyId, refreshKey]);

  return { data, loading, refresh: () => setRefreshKey((x) => x + 1) };
}

async function fetchStream(client: any, id: bigint): Promise<StreamView> {
  const s: any = await client.readContract({
    address: VAULT,
    abi: PAYROLL_VAULT_ABI,
    functionName: "getStream",
    args: [id],
  });
  return {
    id,
    companyId: s.companyId as bigint,
    employee: s.employee as Address,
    startTime: s.startTime as bigint,
    endTime: s.endTime as bigint,
    lastAccrual: s.lastAccrual as bigint,
    cancelled: s.cancelled as boolean,
    ratePerSecondHandle: s.ratePerSecond as `0x${string}`,
    accruedHandle: s.accrued as `0x${string}`,
    paidLifetimeHandle: s.paidLifetime as `0x${string}`,
  };
}

export function usePeriodUnlocks(companyId?: bigint) {
  const client = usePublicClient();
  const [data, setData] = useState<{ periodId: bigint; auditor: Address; blockNumber: bigint }[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!client || companyId === undefined) {
      setData([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const logs = await getLogsChunked(client, {
          address: VAULT,
          event: PERIOD_UNLOCKED_EVENT,
          args: { companyId },
        });
        if (cancelled) return;
        setData(
          logs.map((l) => ({
            periodId: l.args.periodId as bigint,
            auditor: l.args.auditor as Address,
            blockNumber: l.blockNumber!,
          })),
        );
      } catch (e) {
        if (process.env.NODE_ENV !== "production") console.warn("[hooks] usePeriodUnlocks", e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, companyId, refreshKey]);

  return { data, refresh: () => setRefreshKey((x) => x + 1) };
}

export { COMPANY_CREATED_EVENT, STREAM_CREATED_EVENT, STREAM_CANCELLED_EVENT, PERIOD_UNLOCKED_EVENT };
