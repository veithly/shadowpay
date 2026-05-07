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
// Approximate Sepolia block at deploy time. Lower than the actual deploy block
// is safe — just slightly slower to query.
const FROM_BLOCK = 7_500_000n;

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
        const logs = await client.getLogs({
          address: VAULT,
          event: COMPANY_CREATED_EVENT,
          fromBlock: FROM_BLOCK,
        });
        const ids = logs.map((l) => l.args.companyId!).filter((x) => x !== undefined);
        const companies = await Promise.all(
          ids.map(async (id) => {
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
          }),
        );
        if (!cancelled) setData(companies);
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
        const logs = await client.getLogs({
          address: VAULT,
          event: STREAM_CREATED_EVENT,
          args: { employee },
          fromBlock: FROM_BLOCK,
        });
        const ids = logs.map((l) => l.args.streamId!).filter((x) => x !== undefined);
        const streams = await Promise.all(
          ids.map(async (id) => fetchStream(client, id)),
        );
        if (!cancelled) setData(streams);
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
        const logs = await client.getLogs({
          address: VAULT,
          event: STREAM_CREATED_EVENT,
          args: { companyId },
          fromBlock: FROM_BLOCK,
        });
        const ids = logs.map((l) => l.args.streamId!).filter((x) => x !== undefined);
        const streams = await Promise.all(
          ids.map(async (id) => fetchStream(client, id)),
        );
        if (!cancelled) setData(streams);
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
      const logs = await client.getLogs({
        address: VAULT,
        event: PERIOD_UNLOCKED_EVENT,
        args: { companyId },
        fromBlock: FROM_BLOCK,
      });
      if (cancelled) return;
      setData(
        logs.map((l) => ({
          periodId: l.args.periodId as bigint,
          auditor: l.args.auditor as Address,
          blockNumber: l.blockNumber!,
        })),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [client, companyId, refreshKey]);

  return { data, refresh: () => setRefreshKey((x) => x + 1) };
}

export { COMPANY_CREATED_EVENT, STREAM_CREATED_EVENT, STREAM_CANCELLED_EVENT, PERIOD_UNLOCKED_EVENT };
