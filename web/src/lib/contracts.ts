import PayrollVaultAbi from "./abi/PayrollVault.json";
import MockUSDTAbi from "./abi/MockUSDT.json";

/**
 * Sepolia deployment addresses.
 *
 *  - `PayrollVault` was deployed via `npx hardhat deploy --network sepolia`
 *    on May 7 2026 (see contracts/deployments/sepolia/PayrollVault.json).
 *  - `MockUSDT` is the publicly mintable Zama Sepolia underlying token of
 *    the cUSDTMock confidential wrapper. Anyone can mint up to 1,000,000
 *    µUSDT per call.
 */
export const ADDRESSES = {
  sepolia: {
    PayrollVault: "0xbd16E1209Dd9c64EC087192ecE6595092c59BA13" as const,
    MockUSDT:     "0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0" as const,
    cUSDTMock:    "0x4E7B06D78965594eB5EF5414c357ca21E1554491" as const,
  },
} as const;

export const CHAIN_ID = 11155111;

export const PAYROLL_VAULT_ABI = PayrollVaultAbi as any;
export const MOCK_USDT_ABI = MockUSDTAbi as any;

export const USDT_DECIMALS = 6;
