#!/usr/bin/env node
/* Quick post-recording proof: list the latest n transactions sent by each
 * demo wallet so we can paste etherscan links into the README and confirm
 * the walkthrough captured real on-chain activity (not mock state).
 */
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { promises as fs } from "node:fs";
import { createPublicClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..", "..");
const WEB_ENV_LOCAL = join(ROOT, "web", ".env.local");

const RPC_URL = process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
const SCAN_BLOCKS = BigInt(process.env.SCAN_BLOCKS || "240");  // ~48 min default

async function readEnvFile(path) {
  const raw = await fs.readFile(path, "utf-8");
  const map = new Map();
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m) map.set(m[1], m[2]);
  }
  return map;
}

async function main() {
  const env = await readEnvFile(WEB_ENV_LOCAL);
  const accs = {
    employer: privateKeyToAccount(env.get("NEXT_PUBLIC_DEMO_PK_EMPLOYER")).address,
    employee: privateKeyToAccount(env.get("NEXT_PUBLIC_DEMO_PK_EMPLOYEE")).address,
    auditor:  privateKeyToAccount(env.get("NEXT_PUBLIC_DEMO_PK_AUDITOR")).address,
  };

  const pub = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
  const head = await pub.getBlockNumber();
  const fromBlock = head - SCAN_BLOCKS;
  console.log(`Scanning blocks ${fromBlock}..${head} (last ${SCAN_BLOCKS} blocks)\n`);

  for (const [role, addr] of Object.entries(accs)) {
    console.log(`${role.padEnd(9)} ${addr}`);
    const found = [];
    // Walk blocks newest-first so we can stop as soon as we have enough.
    for (let bn = head; bn > fromBlock && found.length < 5; bn--) {
      const block = await pub.getBlock({ blockNumber: bn, includeTransactions: true });
      for (const tx of block.transactions) {
        if (tx.from?.toLowerCase() === addr.toLowerCase()) {
          found.push({ hash: tx.hash, blockNumber: bn, to: tx.to });
          if (found.length >= 5) break;
        }
      }
    }
    if (found.length === 0) {
      console.log(`  (no recent transactions in last ${SCAN_BLOCKS} blocks)`);
    } else {
      for (const t of found) {
        console.log(`  block ${t.blockNumber}  ${t.hash}  -> ${t.to ?? "<contract create>"}`);
        console.log(`    https://sepolia.etherscan.io/tx/${t.hash}`);
      }
    }
    console.log("");
  }
}

main().catch((e) => {
  console.error(e?.shortMessage ?? e?.message ?? e);
  process.exit(1);
});
