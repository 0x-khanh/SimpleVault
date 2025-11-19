// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "../SimpleVault.sol";

/**
 * @title ReentrancyAttacker
 * @notice Test contract to verify reentrancy protection
 * @dev Used only for testing purposes
 */
contract ReentrancyAttacker {
    SimpleVault public vault;
    uint256 public attackCount;
    bool public attacking;

    constructor(SimpleVault _vault) {
        vault = _vault;
    }

    function attack() external payable {
        vault.deposit{value: msg.value}();
        attacking = true;
        attackCount = 0;
        vault.withdraw(msg.value);
    }

    receive() external payable {
        if (attacking && attackCount < 5) {
            attackCount++;
            vault.withdraw(vault.balance(address(this)));
        }
    }
}

