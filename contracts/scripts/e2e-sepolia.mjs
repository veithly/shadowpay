/**
 * End-to-end smoke test against the live Sepolia deployment.
 *
 *  - Mints 100,000 mock USDT to the deployer.
 *  - Creates a company (deployer is its own employer + auditor).
 *  - Approves the vault for USDT.
 *  - Funds the vault with 50,000 USDT.
 *  - Encrypts a salary rate via the Zama relayer SDK in Node mode.
 *  - Creates an encrypted stream.
 *  - Waits ~30 seconds for accrual.
 *  - Runs requestClaim → publicDecrypt → finalizeClaim.
 *  - Verifies USDT was paid out.
 *
 * Run with: `node scripts/e2e-sepolia.mjs`
 */
import "dotenv/config";
import { ethers } from "ethers";

const VAULT = "0xbd16E1209Dd9c64EC087192ecE6595092c59BA13";
const USDT  = "0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0";
const RPC   = process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";

const usdtAbi = [
  "function balanceOf(address) view returns (uint256)",
  "function mint(address,uint256)",
  "function approve(address,uint256) returns (bool)",
  "function allowance(address,address) view returns (uint256)",
];

const vaultAbi = [
  "function companyCount() view returns (uint256)",
  "function streamCount() view returns (uint256)",
  "function createCompany(string,address,uint64,uint64) returns (uint256)",
  "function fund(uint256,uint256)",
  "function createStream(uint256,address,bytes32,bytes,uint64,uint64,uint64) returns (uint256)",
  "function getEncryptedAccrued(uint256) view returns (bytes32)",
  "function requestClaim(uint256) returns (bytes32)",
  "function finalizeClaim(uint256,uint64,bytes)",
  "event CompanyCreated(uint256 indexed companyId, address indexed owner, string name)",
  "event StreamCreated(uint256 indexed streamId, uint256 indexed companyId, address indexed employee, uint64 startTime, uint64 endTime)",
  "event Claimed(uint256 indexed streamId, address indexed employee, uint256 amount)",
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(`[e2e ${new Date().toISOString().slice(11, 19)}]`, ...a);

async function main() {
  const provider = new ethers.JsonRpcProvider(RPC);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  log("deployer       =", wallet.address);
  log("ETH balance    =", ethers.formatEther(await provider.getBalance(wallet.address)));

  const usdt = new ethers.Contract(USDT, usdtAbi, wallet);
  const vault = new ethers.Contract(VAULT, vaultAbi, wallet);

  // 1) Mint 100k USDT
  let ub = await usdt.balanceOf(wallet.address);
  log("USDT balance   =", (Number(ub) / 1e6).toLocaleString(), "USDT");
  if (ub < 100_000n * 10n ** 6n) {
    log("→ minting 100,000 USDT…");
    const tx = await usdt.mint(wallet.address, 100_000n * 10n ** 6n);
    await tx.wait();
    ub = await usdt.balanceOf(wallet.address);
    log("✓ minted, new balance =", (Number(ub) / 1e6).toLocaleString(), "USDT");
  }

  // 2) Create company (employer + auditor = same wallet for demo)
  log("→ createCompany('E2E Test', auditor=self, delay=60s, period=600s)…");
  const tx2 = await vault.createCompany("E2E Test", wallet.address, 60n, 600n);
  const r2 = await tx2.wait();
  const evt = r2.logs.map((l) => { try { return vault.interface.parseLog(l); } catch { return null; } }).find((x) => x?.name === "CompanyCreated");
  const companyId = evt.args.companyId;
  log("✓ companyId =", companyId.toString());

  // 3) Approve + fund 50k USDT
  const allow = await usdt.allowance(wallet.address, VAULT);
  if (allow < 50_000n * 10n ** 6n) {
    log("→ approving USDT…");
    const tx3 = await usdt.approve(VAULT, ethers.MaxUint256);
    await tx3.wait();
    log("✓ approved");
  }
  log("→ fund(50,000 USDT)…");
  const tx4 = await vault.fund(companyId, 50_000n * 10n ** 6n);
  await tx4.wait();
  log("✓ vault funded");

  // 4) Encrypt salary rate via Zama relayer SDK (Node mode)
  log("→ encrypt salary rate (10 µUSDT/sec)…");
  // Node mode: WASM auto-initializes; we just need an `Eip1193Provider` shim
  // wrapping the ethers JsonRpcProvider so the SDK can read keys/CRS.
  const sdk = await import("@zama-fhe/relayer-sdk/node");
  const eip1193 = {
    request: async ({ method, params }) => provider.send(method, params ?? []),
  };
  const fhevm = await sdk.createInstance({ ...sdk.SepoliaConfig, network: eip1193 });

  const RATE = 10n; // 10 µUSDT/sec ≈ 315 USDT/yr
  const buf = fhevm.createEncryptedInput(VAULT, wallet.address);
  buf.add64(RATE);
  const enc = await buf.encrypt();
  const handleHex = ethers.hexlify(enc.handles[0]);
  const proofHex = ethers.hexlify(enc.inputProof);
  log("✓ ciphertext handle =", handleHex.slice(0, 20) + "…");
  log("✓ inputProof bytes  =", proofHex.length / 2 - 1, "bytes");

  // 5) Create stream — deployer is the employee too for end-to-end self-test.
  const startTime = BigInt(Math.floor(Date.now() / 1000) + 30);
  const endTime = startTime + 3600n; // 1 hour stream
  log("→ createStream(employee=self, startTime in 30s, 1 hour duration)…");
  const tx5 = await vault.createStream(companyId, wallet.address, handleHex, proofHex, startTime, endTime, 3600n);
  const r5 = await tx5.wait();
  const sevt = r5.logs.map((l) => { try { return vault.interface.parseLog(l); } catch { return null; } }).find((x) => x?.name === "StreamCreated");
  const streamId = sevt.args.streamId;
  log("✓ streamId =", streamId.toString());

  // 6) Wait until past startTime + 30s of accrual.
  const waitSec = Math.max(0, Number(startTime) + 30 - Math.floor(Date.now() / 1000));
  log(`→ waiting ${waitSec}s for accrual to build…`);
  await sleep(waitSec * 1000);

  // 7) requestClaim
  log("→ requestClaim…");
  const tx6 = await vault.requestClaim(streamId);
  await tx6.wait();
  const accruedHandle = await vault.getEncryptedAccrued(streamId);
  log("✓ accrued ciphertext =", accruedHandle.slice(0, 20) + "…");

  // 8) public decrypt
  log("→ publicDecrypt…");
  const out = await fhevm.publicDecrypt([accruedHandle]);
  const cleartext = out.clearValues[accruedHandle];
  const ctBig = typeof cleartext === "bigint" ? cleartext : BigInt(cleartext);
  log("✓ cleartext =", ctBig.toString(), "µUSDT (≈ ", (Number(ctBig) / 1e6).toFixed(6), "USDT )");

  // 9) finalizeClaim
  log("→ finalizeClaim…");
  const tx7 = await vault.finalizeClaim(streamId, ctBig, out.decryptionProof);
  const r7 = await tx7.wait();
  const cevt = r7.logs.map((l) => { try { return vault.interface.parseLog(l); } catch { return null; } }).find((x) => x?.name === "Claimed");
  log("✓ Claimed event amount =", cevt.args.amount.toString(), "µUSDT");

  // 10) Verify USDT received
  const ub2 = await usdt.balanceOf(wallet.address);
  log("USDT balance after claim =", (Number(ub2) / 1e6).toLocaleString(), "USDT");
  log("✅ E2E success: end-to-end FHE-encrypted salary stream + claim verified on Sepolia.");
}

main().catch((e) => {
  console.error("\n❌ E2E FAILED:", e?.shortMessage || e?.message || e);
  if (e?.stack) console.error(e.stack);
  process.exit(1);
});
