import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

/**
 * ShadowPay deploy script.
 *
 *   - On Sepolia we use the publicly mintable Zama mock USDT
 *     (the underlying token of cUSDTMock):
 *       0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0
 *
 *   - On any other network (local Hardhat, Anvil, custom devnet) we
 *     deploy our own `MockUSDT` for end-to-end tests.
 */
const SEPOLIA_USDT_MOCK = "0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployments, getNamedAccounts, network } = hre;
  const { deploy } = deployments;
  const { deployer } = await getNamedAccounts();

  let usdtAddress: string;
  if (network.name === "sepolia") {
    usdtAddress = SEPOLIA_USDT_MOCK;
    console.log(`[ShadowPay] Using Sepolia mock USDT at ${usdtAddress}`);
  } else {
    const mock = await deploy("MockUSDT", { from: deployer, log: true, args: [] });
    usdtAddress = mock.address;
  }

  const vault = await deploy("PayrollVault", {
    from: deployer,
    args: [usdtAddress],
    log: true,
  });
  console.log(`[ShadowPay] PayrollVault deployed at ${vault.address} (USDT=${usdtAddress})`);
};

export default func;
func.id = "deploy_shadowpay";
func.tags = ["ShadowPay", "PayrollVault"];
