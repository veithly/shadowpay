const { ethers } = require("ethers");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });

const PK = process.env.PRIVATE_KEY;
const RPC = process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";

(async () => {
  if (!PK) {
    console.error("PRIVATE_KEY missing in contracts/.env");
    process.exit(1);
  }
  const wallet = new ethers.Wallet(PK);
  console.log("Address:", wallet.address);
  try {
    const provider = new ethers.JsonRpcProvider(RPC);
    const [bal, network] = await Promise.all([
      provider.getBalance(wallet.address),
      provider.getNetwork(),
    ]);
    console.log(
      `Balance: ${ethers.formatEther(bal)} ETH (chainId=${network.chainId.toString()}) via ${RPC}`,
    );
  } catch (e) {
    console.error("RPC err:", e.message);
    process.exit(2);
  }
})();
