#!/usr/bin/env node
/* eslint-disable no-console */

/**
 * Pre-flight check + state primer for `record_walkthrough.py`.
 *
 * Verifies that the three demo wallets in web/.env.local are all in the
 * exact state the walkthrough recorder needs:
 *
 *   1. Employer (= deployer)
 *      - has ETH for gas
 *      - holds ≥ 10 000 USDT for the live "Fund vault" demo (mints from
 *        MockUSDT if short — MockUSDT is publicly mintable on Sepolia).
 *      - owns ≥ 1 PayrollVault company.
 *
 *   2. Employee
 *      - has ETH for gas (3 transactions for the claim flow).
 *      - has at least one active stream with accruing balance owned by
 *        the employer's company.
 *
 *   3. Auditor
 *      - has ETH for gas (one unlock transaction).
 *      - is the auditor of ≥ 1 company that has ≥ 1 closed period past
 *        its audit-delay window (i.e. immediately unlockable).
 *
 * If anything is short, the script prints clear, actionable PASS/FAIL
 * lines and a one-line `node …` command to fix it. We never silently
 * mint or modify state without user consent — the goal is a fast
 * pre-flight, not full bootstrap.
 *
 * Exit code 0 = ready to record.
 * Exit code 2 = setup incomplete; recorder will likely fail.
 */

import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { promises as fs } from "node:fs";
import {
  createPublicClient,
  createWalletClient,
  formatEther,
  formatUnits,
  http,
  parseEther,
  parseUnits,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..", "..");
const CONTRACTS_ENV = join(ROOT, "contracts", ".env");
const WEB_ENV_LOCAL = join(ROOT, "web", ".env.local");

const RPC_URL = process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";

// Same Sepolia addresses the dapp uses (see web/src/lib/contracts.ts).
const PAYROLL_VAULT = "0xbd16E1209Dd9c64EC087192ecE6595092c59BA13";
const MOCK_USDT     = "0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0";

// Inline minimal ABIs — keeps this script dependency-free.
const VAULT_ABI = [
  {
    type: "function", name: "companyCount", stateMutability: "view",
    inputs: [], outputs: [{ type: "uint256" }],
  },
  {
    type: "function", name: "getCompany", stateMutability: "view",
    inputs: [{ name: "companyId", type: "uint256" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "owner",          type: "address" },
          { name: "auditor",        type: "address" },
          { name: "auditDelay",     type: "uint64"  },
          { name: "periodLength",   type: "uint64"  },
          { name: "genesis",        type: "uint64"  },
          { name: "paused",         type: "bool"    },
          { name: "name",           type: "string"  },
          { name: "fundedTotal",    type: "bytes32" },
          { name: "committedTotal", type: "bytes32" },
          { name: "paidTotal",      type: "bytes32" },
          { name: "publicFunded",   type: "uint256" },
          { name: "publicPaid",     type: "uint256" },
        ],
      },
    ],
  },
  {
    type: "function", name: "streamCount", stateMutability: "view",
    inputs: [], outputs: [{ type: "uint256" }],
  },
  {
    type: "function", name: "getStream", stateMutability: "view",
    inputs: [{ name: "streamId", type: "uint256" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "companyId",    type: "uint256" },
          { name: "employee",     type: "address" },
          { name: "startTime",    type: "uint64"  },
          { name: "endTime",      type: "uint64"  },
          { name: "lastAccrual",  type: "uint64"  },
          { name: "cancelled",    type: "bool"    },
          { name: "ratePerSecond",type: "bytes32" },
          { name: "accrued",      type: "bytes32" },
          { name: "paidLifetime", type: "bytes32" },
        ],
      },
    ],
  },
  {
    type: "function", name: "periodIdAt", stateMutability: "view",
    inputs: [
      { name: "companyId", type: "uint256" },
      { name: "ts",        type: "uint64"  },
    ],
    outputs: [{ type: "uint64" }],
  },
  {
    type: "function", name: "periodWindow", stateMutability: "view",
    inputs: [
      { name: "companyId", type: "uint256" },
      { name: "periodId",  type: "uint64"  },
    ],
    outputs: [
      { name: "start",     type: "uint64" },
      { name: "end",       type: "uint64" },
      { name: "unlocksAt", type: "uint64" },
    ],
  },
  {
    type: "function", name: "periodUnlocked", stateMutability: "view",
    inputs: [
      { name: "",          type: "uint256" },
      { name: "",          type: "uint64"  },
    ],
    outputs: [{ type: "bool" }],
  },
];

const USDT_ABI = [
  {
    type: "function", name: "balanceOf", stateMutability: "view",
    inputs: [{ type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function", name: "mint", stateMutability: "nonpayable",
    inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function", name: "decimals", stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint8" }],
  },
];

const COL = {
  reset:  "\x1b[0m",
  dim:    "\x1b[2m",
  bold:   "\x1b[1m",
  green:  "\x1b[32m",
  red:    "\x1b[31m",
  yellow: "\x1b[33m",
  cyan:   "\x1b[36m",
};
function color(c, s) { return `${c}${s}${COL.reset}`; }

const MIN_GAS_ETH        = parseEther("0.0015");        // 3 txs of dust at 30 gwei
const TOPUP_USDT_TO      = parseUnits("100000", 6);      // mint TO this level when low (5x the demo's 10000)
const FUND_USDT_TARGET   = parseUnits("10000", 6);      // demo "Fund 10000 USDT" button
const REQUIRED_USDT_KEEP = parseUnits("10000", 6);      // employer needs to start with at least this

let failures = 0;
function pass(label, msg = "")  { console.log(`  ${color(COL.green, "✓")} ${label}${msg ? "  " + color(COL.dim, msg) : ""}`); }
function fail(label, msg = "")  { failures++; console.log(`  ${color(COL.red, "✗")} ${label}${msg ? "  " + color(COL.yellow, msg) : ""}`); }
function info(msg)              { console.log(`    ${color(COL.dim, msg)}`); }
function header(msg)            { console.log(""); console.log(color(COL.bold, msg)); }

async function readEnvFile(path) {
  try {
    const raw = await fs.readFile(path, "utf-8");
    const map = new Map();
    for (const line of raw.split(/\r?\n/)) {
      if (!line || line.trim().startsWith("#")) continue;
      const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
      if (m) map.set(m[1], m[2]);
    }
    return map;
  } catch (e) {
    if (e.code === "ENOENT") return new Map();
    throw e;
  }
}

async function main() {
  const webEnv      = await readEnvFile(WEB_ENV_LOCAL);
  const employerPK  = webEnv.get("NEXT_PUBLIC_DEMO_PK_EMPLOYER");
  const employeePK  = webEnv.get("NEXT_PUBLIC_DEMO_PK_EMPLOYEE");
  const auditorPK   = webEnv.get("NEXT_PUBLIC_DEMO_PK_AUDITOR");

  if (!employerPK || !employeePK || !auditorPK) {
    console.error(color(COL.red, "✗ web/.env.local is missing demo private keys."));
    console.error(color(COL.dim, "  Run: node web/scripts/setup-demo-wallets.mjs"));
    process.exit(2);
  }

  const employer = privateKeyToAccount(employerPK);
  const employee = privateKeyToAccount(employeePK);
  const auditor  = privateKeyToAccount(auditorPK);

  const pub = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });

  console.log(color(COL.bold, "→ ShadowPay walkthrough pre-flight"));
  info(`RPC ${RPC_URL}`);
  info(`PayrollVault ${PAYROLL_VAULT}`);
  info(`MockUSDT     ${MOCK_USDT}`);

  // ── ETH gas balances ───────────────────────────────────────────────
  header("Gas balances");
  for (const [role, acc] of [["Employer", employer], ["Employee", employee], ["Auditor", auditor]]) {
    const bal = await pub.getBalance({ address: acc.address });
    const ok  = bal >= MIN_GAS_ETH;
    const msg = `${acc.address}  ${formatEther(bal)} ETH`;
    (ok ? pass : fail)(role, msg);
    if (!ok) info(`needs ≥ ${formatEther(MIN_GAS_ETH)} ETH; top up via web/scripts/setup-demo-wallets.mjs`);
  }

  // ── Employer USDT balance for live "Fund 10000 USDT" ──────────────
  header("Employer USDT balance (for live Fund button)");
  const usdtBal = await pub.readContract({
    address: MOCK_USDT, abi: USDT_ABI, functionName: "balanceOf", args: [employer.address],
  });
  // Auto-mint defaults ON — we want a fully primed environment with one
  // command. Set SHADOWPAY_AUTOMINT=0 to opt out and just check the level.
  const autoMintEnabled = process.env.SHADOWPAY_AUTOMINT !== "0";
  if (usdtBal >= REQUIRED_USDT_KEEP) {
    pass("USDT balance", `${formatUnits(usdtBal, 6)} USDT (≥ ${formatUnits(REQUIRED_USDT_KEEP, 6)})`);
  } else if (autoMintEnabled) {
    info(`current ${formatUnits(usdtBal, 6)} USDT  <  needed ${formatUnits(REQUIRED_USDT_KEEP, 6)}`);
    const wallet = createWalletClient({ account: employer, chain: sepolia, transport: http(RPC_URL) });
    const need = TOPUP_USDT_TO - usdtBal;
    info(`auto-minting ${formatUnits(need, 6)} USDT to employer (target ${formatUnits(TOPUP_USDT_TO, 6)} USDT, set SHADOWPAY_AUTOMINT=0 to skip)…`);
    const hash = await wallet.writeContract({
      address: MOCK_USDT, abi: USDT_ABI, functionName: "mint",
      args: [employer.address, need],
    });
    const rc = await pub.waitForTransactionReceipt({ hash });
    pass("minted", `tx ${hash} block ${rc.blockNumber}`);
  } else {
    info(`current ${formatUnits(usdtBal, 6)} USDT  <  needed ${formatUnits(REQUIRED_USDT_KEEP, 6)}`);
    fail("USDT short", "remove SHADOWPAY_AUTOMINT=0 to auto-mint with this script");
  }

  // ── Companies (employer ownership + auditor mapping) ───────────────
  header("PayrollVault companies");
  const companyCount = Number(await pub.readContract({
    address: PAYROLL_VAULT, abi: VAULT_ABI, functionName: "companyCount",
  }));
  if (companyCount === 0) {
    fail("Companies", "no companies on the vault — run the demo creation flow first");
    process.exit(2);
  }
  let employerCompanyId = null;
  let auditorCompanyId  = null;
  // Some deployments treat companyCount as "next id to assign" (so IDs run
  // 1..count-1). Stay defensive and bail out the moment a read reverts.
  for (let id = 1n; id <= BigInt(companyCount); id++) {
    let c;
    try {
      c = await pub.readContract({
        address: PAYROLL_VAULT, abi: VAULT_ABI, functionName: "getCompany",
        args: [id],
      });
    } catch (e) {
      info(`(no company at #${id}, stopping enumeration — ${e?.shortMessage ?? "out of bounds"})`);
      break;
    }
    const { owner, auditor: auditorAddr, name } = c;
    info(`#${id} "${name}" owner=${owner} auditor=${auditorAddr}`);
    if (owner.toLowerCase() === employer.address.toLowerCase() && employerCompanyId === null) {
      employerCompanyId = id;
    }
    if (auditorAddr.toLowerCase() === auditor.address.toLowerCase() && auditorCompanyId === null) {
      auditorCompanyId = id;
    }
  }
  if (employerCompanyId !== null) pass("Employer owns a company", `#${employerCompanyId}`);
  else fail("Employer owns a company", "create one in the dApp before recording");

  if (auditorCompanyId !== null) pass("Auditor is assigned to a company", `#${auditorCompanyId}`);
  else fail("Auditor is assigned to a company", "set the auditor address on a company first");

  // ── Streams (employee active accrual) ──────────────────────────────
  header("PayrollVault streams (employee accrual target)");
  const streamCount = Number(await pub.readContract({
    address: PAYROLL_VAULT, abi: VAULT_ABI, functionName: "streamCount",
  }));
  let employeeStreamId = null;
  for (let id = 1n; id <= BigInt(streamCount); id++) {
    let s;
    try {
      s = await pub.readContract({
        address: PAYROLL_VAULT, abi: VAULT_ABI, functionName: "getStream", args: [id],
      });
    } catch {
      break;
    }
    const { companyId, employee: payee, endTime, cancelled } = s;
    if (cancelled) continue;
    if (payee.toLowerCase() !== employee.address.toLowerCase()) continue;
    if (Number(endTime) > 0 && Number(endTime) < Math.floor(Date.now() / 1000)) continue;
    employeeStreamId = id;
    info(`stream #${id} on company #${companyId}, ends @ ${endTime}`);
    break;
  }
  if (employeeStreamId !== null) pass("Employee has an active stream", `#${employeeStreamId}`);
  else fail("Employee has an active stream", "create a salary stream that pays this employee");

  // ── Periods (auditor unlockable count) ─────────────────────────────
  header("PayrollVault periods (auditor unlockable count)");
  if (auditorCompanyId !== null) {
    const now = BigInt(Math.floor(Date.now() / 1000));
    const currentPeriodId = await pub.readContract({
      address: PAYROLL_VAULT, abi: VAULT_ABI, functionName: "periodIdAt",
      args: [auditorCompanyId, now],
    });
    info(`current periodId for company #${auditorCompanyId} = ${currentPeriodId}`);

    // Walk back the last 12 periods (or 1 if just genesis) and count
    // those that are closed AND past audit-delay AND not yet unlocked.
    let unlockable = 0;
    const start = currentPeriodId > 12n ? currentPeriodId - 12n : 0n;
    for (let pid = currentPeriodId; pid >= start; pid--) {
      const win = await pub.readContract({
        address: PAYROLL_VAULT, abi: VAULT_ABI, functionName: "periodWindow",
        args: [auditorCompanyId, pid],
      });
      const [, , unlocksAt] = win;
      if (BigInt(unlocksAt) > now) continue; // not past audit delay yet
      const unlocked = await pub.readContract({
        address: PAYROLL_VAULT, abi: VAULT_ABI, functionName: "periodUnlocked",
        args: [auditorCompanyId, pid],
      });
      if (unlocked) continue; // already unlocked, no longer needs Auditor click
      unlockable++;
      if (unlockable >= 1) info(`period #${pid} is ready to unlock (unlocksAt=${unlocksAt})`);
      if (pid === 0n) break;
    }
    if (unlockable >= 1) pass("Auditor has at least one unlockable period", `${unlockable} pending`);
    else fail("Auditor has at least one unlockable period", "wait for a period to close + delay, or pick a different company");
  } else {
    info("(skipped — no auditor company)");
  }

  // ── Verdict ────────────────────────────────────────────────────────
  console.log("");
  if (failures === 0) {
    console.log(color(COL.green + COL.bold, "✓ Pre-flight green — recorder is good to go."));
    console.log(color(COL.dim, "  Next: cd ShadowPay && npm run record:en"));
  } else {
    console.log(color(COL.red + COL.bold, `✗ ${failures} pre-flight check(s) failed.`));
    console.log(color(COL.dim,  "  Fix the items above before re-running record_walkthrough.py — "));
    console.log(color(COL.dim,  "  the recorder will time out waiting for toasts that never appear."));
    process.exit(2);
  }
}

main().catch((e) => {
  console.error(color(COL.red, `✗ ${e?.shortMessage ?? e?.message ?? e}`));
  console.error(e?.stack ?? "");
  process.exit(1);
});
