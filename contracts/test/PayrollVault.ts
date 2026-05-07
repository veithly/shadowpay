import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { MockUSDT, MockUSDT__factory, PayrollVault, PayrollVault__factory } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  employer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
  auditor: HardhatEthersSigner;
};

async function deployFixture() {
  const usdtFactory = (await ethers.getContractFactory("MockUSDT")) as MockUSDT__factory;
  const usdt = (await usdtFactory.deploy()) as MockUSDT;
  const usdtAddress = await usdt.getAddress();

  const vaultFactory = (await ethers.getContractFactory("PayrollVault")) as PayrollVault__factory;
  const vault = (await vaultFactory.deploy(usdtAddress)) as PayrollVault;
  const vaultAddress = await vault.getAddress();

  return { usdt, usdtAddress, vault, vaultAddress };
}

describe("PayrollVault", function () {
  let signers: Signers;
  let usdt: MockUSDT;
  let usdtAddress: string;
  let vault: PayrollVault;
  let vaultAddress: string;

  before(async function () {
    const all = await ethers.getSigners();
    signers = {
      deployer: all[0],
      employer: all[1],
      alice: all[2],
      bob: all[3],
      auditor: all[4],
    };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn("PayrollVault hardhat tests require the FHEVM mock environment. Skipping on Sepolia.");
      this.skip();
    }
    ({ usdt, usdtAddress, vault, vaultAddress } = await deployFixture());
  });

  it("creates a company with encrypted aggregates initialised to zero", async function () {
    const tx = await vault
      .connect(signers.employer)
      .createCompany("Acme Inc.", signers.auditor.address, 60n, 3600n);
    await tx.wait();

    const c = await vault.getCompany(0n);
    expect(c.owner).to.eq(signers.employer.address);
    expect(c.auditor).to.eq(signers.auditor.address);
    expect(c.auditDelay).to.eq(60n);
    expect(c.periodLength).to.eq(3600n);

    const clearFunded = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      c.fundedTotal,
      vaultAddress,
      signers.employer,
    );
    expect(clearFunded).to.eq(0n);
  });

  it("funds a company in plain USDT and updates encrypted total", async function () {
    await (
      await vault.connect(signers.employer).createCompany("Acme", signers.auditor.address, 60n, 3600n)
    ).wait();

    const amount = 1_000n * 10n ** 6n; // 1k USDT
    await (await usdt.mint(signers.employer.address, amount)).wait();
    await (await usdt.connect(signers.employer).approve(vaultAddress, amount)).wait();
    await (await vault.connect(signers.employer).fund(0n, amount)).wait();

    expect(await usdt.balanceOf(vaultAddress)).to.eq(amount);
    const c = await vault.getCompany(0n);
    expect(c.publicFunded).to.eq(amount);

    const clear = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      c.fundedTotal,
      vaultAddress,
      signers.employer,
    );
    expect(clear).to.eq(amount);
  });

  it("creates an encrypted-rate stream and accrues correctly", async function () {
    await (
      await vault.connect(signers.employer).createCompany("Acme", signers.auditor.address, 60n, 3600n)
    ).wait();
    const fund = 1_000_000n * 10n ** 6n;
    await (await usdt.mint(signers.employer.address, fund)).wait();
    await (await usdt.connect(signers.employer).approve(vaultAddress, fund)).wait();
    await (await vault.connect(signers.employer).fund(0n, fund)).wait();

    const ratePerSecond = 100n; // 100 µUSDT/sec ≈ 8.64 USDT / day
    const enc = await fhevm
      .createEncryptedInput(vaultAddress, signers.employer.address)
      .add64(ratePerSecond)
      .encrypt();

    const startTime = BigInt((await ethers.provider.getBlock("latest"))!.timestamp + 5);
    await (
      await vault
        .connect(signers.employer)
        .createStream(0n, signers.alice.address, enc.handles[0], enc.inputProof, startTime, 0n, 30n * 86400n)
    ).wait();

    // Move time well past the start so we see deterministic accrual
    await time.increaseTo(Number(startTime) + 3600);

    // Accrued is initialised but empty until a state-changing call. Use
    // requestClaim to push accrual onto the chain (employee-only).
    await (await vault.connect(signers.alice).requestClaim(0n)).wait();

    const updated = await vault.getEncryptedAccrued(0n);
    const clear = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      updated,
      vaultAddress,
      signers.alice,
    );
    // We expect at least 1 hour of accrual (3600s * rate).
    expect(clear).to.be.gte(ratePerSecond * 3600n);
  });

  it("auditor cannot unlock a period before the delay elapsed", async function () {
    await (
      await vault.connect(signers.employer).createCompany("Acme", signers.auditor.address, 60n, 3600n)
    ).wait();
    await expect(vault.connect(signers.auditor).unlockForAudit(0n, 0n, [])).to.be.reverted;
  });

  it("auditor can unlock once the period + delay elapsed", async function () {
    const periodLength = 60n; // very short for tests
    const delay = 10n;
    await (
      await vault.connect(signers.employer).createCompany("Acme", signers.auditor.address, delay, periodLength)
    ).wait();
    // advance past period 0
    await time.increase(Number(periodLength + delay + 1n));
    await (await vault.connect(signers.auditor).unlockForAudit(0n, 0n, [])).wait();
    expect(await vault.periodUnlocked(0n, 0n)).to.eq(true);
  });
});
