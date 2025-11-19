// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title FailingReceiver
 * @notice Test contract that can revert on receive
 * @dev Used only for testing purposes
 */
contract FailingReceiver {
    bool public shouldRevert;

    function setShouldRevert(bool _shouldRevert) external {
        shouldRevert = _shouldRevert;
    }

    function depositToVault(address vault) external payable {
        (bool success, ) = vault.call{value: msg.value}(
            abi.encodeWithSignature("deposit()")
        );
        require(success, "Deposit failed");
    }

    receive() external payable {
        if (shouldRevert) {
            revert("Transfer failed");
        }
    }
}

