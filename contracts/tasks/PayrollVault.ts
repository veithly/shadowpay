import { task, types } from "hardhat/config";

/**
 * Convenience CLI tasks for the ShadowPay PayrollVault contract.
 * Run `npx hardhat help <task>` for argument details.
 */

task("payroll:address", "Print the deployed PayrollVault and MockUSDT addresses").setAction(async (_args, hre) => {
  const { deployments } = hre;
  const vault = await deployments.get("PayrollVault");
  const usdt = await deployments.getOrNull("MockUSDT");
  console.log("PayrollVault:", vault.address);
  console.log("MockUSDT    :", usdt?.address ?? "(using external USDT)");
});

task("payroll:create-company", "Create a new company tenant")
  .addParam("name", "Display name", undefined, types.string)
  .addParam("auditor", "Auditor wallet address", undefined, types.string)
  .addOptionalParam("delay", "Audit delay seconds", "604800", types.string) // 7d default
  .addOptionalParam("period", "Period length seconds", "2592000", types.string) // 30d default
  .setAction(async (args, hre) => {
    const { ethers, deployments } = hre;
    const v = await deployments.get("PayrollVault");
    const vault = await ethers.getContractAt("PayrollVault", v.address);
    const tx = await vault.createCompany(args.name, args.auditor, BigInt(args.delay), BigInt(args.period));
    const r = await tx.wait();
    console.log("createCompany tx:", r?.hash);
  });

task("payroll:fund", "Fund a company vault with mock USDT")
  .addParam("companyId", "Company ID", undefined, types.string)
  .addParam("amount", "Amount in micro-USDT", undefined, types.string)
  .setAction(async (args, hre) => {
    const { ethers, deployments } = hre;
    const v = await deployments.get("PayrollVault");
    const u = await deployments.get("MockUSDT");
    const vault = await ethers.getContractAt("PayrollVault", v.address);
    const usdt = await ethers.getContractAt("MockUSDT", u.address);
    const [signer] = await ethers.getSigners();
    await (await usdt.mint(signer.address, BigInt(args.amount))).wait();
    await (await usdt.approve(v.address, BigInt(args.amount))).wait();
    const tx = await vault.fund(BigInt(args.companyId), BigInt(args.amount));
    const r = await tx.wait();
    console.log("fund tx:", r?.hash);
  });
