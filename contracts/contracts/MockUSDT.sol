// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

/**
 * @title MockUSDT
 * @notice Minimal ERC-20 used as the funding asset for ShadowPay's PayrollVault.
 *         Anyone can mint up to 1,000,000 tokens per call so demos and tests
 *         remain frictionless. On Sepolia we point the vault at the
 *         publicly-mintable Zama mock USDT at
 *         0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0; this contract is only
 *         deployed for local Hardhat networks.
 */
contract MockUSDT {
    string public constant name = "ShadowPay Mock USDT";
    string public constant symbol = "USDT";
    uint8 public constant decimals = 6;
    uint256 public totalSupply;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    error MintLimit();
    error InsufficientBalance();
    error InsufficientAllowance();

    /// @notice Mint up to 1,000,000 (1e12 micro-USDT) tokens per call.
    function mint(address to, uint256 amount) external {
        if (amount > 1_000_000 * 10 ** decimals) revert MintLimit();
        totalSupply += amount;
        balanceOf[to] += amount;
        emit Transfer(address(0), to, amount);
    }

    function transfer(address to, uint256 value) external returns (bool) {
        _transfer(msg.sender, to, value);
        return true;
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed < value) revert InsufficientAllowance();
        if (allowed != type(uint256).max) {
            allowance[from][msg.sender] = allowed - value;
        }
        _transfer(from, to, value);
        return true;
    }

    function _transfer(address from, address to, uint256 value) internal {
        if (balanceOf[from] < value) revert InsufficientBalance();
        unchecked {
            balanceOf[from] -= value;
        }
        balanceOf[to] += value;
        emit Transfer(from, to, value);
    }
}
