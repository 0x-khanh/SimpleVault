// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title SimpleVault
 * @notice A secure vault contract that allows users to deposit and withdraw funds with a configurable fee mechanism
 * @dev This contract implements security best practices including reentrancy protection,
 *      checks-effects-interactions pattern, and proper access control.
 * @author Smart Contract Engineer - Khanh Nguyen
 */
contract SimpleVault {
    /// @notice The address that owns this contract and can withdraw fees
    address public owner;
    
    /// @notice Fee percentage in basis points (e.g., 50 = 0.5%)
    uint256 public feePercent;
    
    /// @notice Total fees collected from withdrawals
    uint256 public collectedFees;
    
    /// @notice Mapping of user addresses to their deposit balances
    mapping(address => uint256) public balance;
    
    /// @notice Array of all addresses that have deposited funds
    address[] public depositors;

    /// @notice Reentrancy guard to prevent reentrancy attacks
    bool private locked;

    /**
     * @notice Constructs the SimpleVault contract
     * @dev Sets the deployer as owner and initializes fee to 50 basis points (0.5%)
     */
    constructor() {
        owner = msg.sender; // Fixed: Use msg.sender instead of tx.origin for security
        feePercent = 50; // 50 basis points = 0.5%
    }

    /**
     * @notice Modifier to restrict function access to the contract owner only
     * @dev Uses msg.sender instead of tx.origin to prevent phishing attacks
     */
    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    /**
     * @notice Modifier to prevent reentrancy attacks
     * @dev Uses a simple boolean lock pattern. More complex contracts might use OpenZeppelin's ReentrancyGuard
     */
    modifier nonReentrant() {
        require(!locked, "reentrant call");
        locked = true;
        _;
        locked = false;
    }

    /// @notice Emitted when a user deposits funds
    event Deposited(address indexed who, uint256 amount);
    
    /// @notice Emitted when a user withdraws funds
    event Withdrawn(address indexed who, uint256 amount);
    
    /// @notice Emitted when fees are collected from a withdrawal
    event FeeTaken(address indexed by, uint256 fee);
    
    /// @notice Emitted when contract ownership is transferred
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    /**
     * @notice Allows users to deposit ETH into the vault
     * @dev Automatically adds the sender to the depositors array if this is their first deposit
     * @dev Emits a Deposited event with the sender's address and deposit amount
     */
    function deposit() external payable {
        require(msg.value > 0, "no-eth");
        if (balance[msg.sender] == 0) {
            depositors.push(msg.sender);
        }
        balance[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    /**
     * @notice Allows users to withdraw their deposited funds (minus fee)
     * @param amount The amount to withdraw from the user's balance
     * @dev Implements checks-effects-interactions pattern to prevent reentrancy
     * @dev Fee is calculated as: amount * feePercent / 10000
     * @dev Emits FeeTaken and Withdrawn events
     * @dev Reverts if user has insufficient balance or amount is zero
     */
    function withdraw(uint256 amount) external nonReentrant {
        require(balance[msg.sender] >= amount, "insufficient");
        require(amount > 0, "zero amount");
        
        // CHECKS: Already validated above
        // EFFECTS: Update state before external call (prevents reentrancy)
        balance[msg.sender] -= amount;
        
        uint256 fee = (amount * feePercent) / 10000;
        uint256 payout = amount - fee;
        collectedFees += fee;
        
        emit FeeTaken(msg.sender, fee);
        emit Withdrawn(msg.sender, payout);
        
        // INTERACTIONS: External call after all state updates
        (bool success, ) = msg.sender.call{value: payout}("");
        require(success, "transfer-failed");
    }

    /**
     * @notice Allows the owner to withdraw all collected fees
     * @param to The address to send the fees to
     * @dev Only callable by the contract owner
     * @dev Reverts if there are no fees to withdraw or if recipient is zero address
     */
    function withdrawFees(address payable to) external onlyOwner {
        require(collectedFees > 0, "no-fees");
        require(to != address(0), "zero address");
        uint256 amt = collectedFees;
        collectedFees = 0; // Clear fees before external call (CEI pattern)
        (bool ok, ) = to.call{value: amt}("");
        require(ok, "fee-withdraw-failed");
    }

    /**
     * @notice Emergency function to withdraw all funds back to depositors
     * @dev Only callable by the contract owner
     * @dev Implements checks-effects-interactions pattern with error handling
     * @dev If a transfer fails, the balance is restored to prevent fund loss
     * @dev Clears the depositors array after processing
     */
    function emergencyWithdrawAll() external onlyOwner nonReentrant {
        uint256 length = depositors.length;
        for (uint i = 0; i < length; ++i) {
            address depositor = depositors[i];
            uint256 bal = balance[depositor];
            if (bal > 0) {
                // EFFECTS: Update state before external call
                balance[depositor] = 0;
                // INTERACTIONS: External call
                (bool ok, ) = payable(depositor).call{value: bal}("");
                if (!ok) {
                    // Revert balance if transfer fails (e.g., contract reverts)
                    balance[depositor] = bal;
                }
            }
        }
        // Clear the depositors array to prevent gas waste on subsequent calls
        delete depositors;
    }

    /**
     * @notice Transfers ownership of the contract to a new address
     * @param newOwner The address of the new owner
     * @dev Only callable by the current owner
     * @dev Emits OwnershipTransferred event
     * @dev Reverts if newOwner is the zero address
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "zero");
        address oldOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(oldOwner, newOwner);
    }

    /**
     * @notice Returns the total number of depositors
     * @return The length of the depositors array
     */
    function getDepositorCount() external view returns (uint256) {
        return depositors.length;
    }

    /**
     * @notice Returns the depositor address at a specific index
     * @param index The index in the depositors array
     * @return The address of the depositor at the given index
     * @dev Reverts if index is out of bounds
     */
    function getDepositor(uint256 index) external view returns (address) {
        require(index < depositors.length, "index out of bounds");
        return depositors[index];
    }

    /**
     * @notice Fallback function to allow direct ETH transfers to the contract
     * @dev Automatically calls deposit() when ETH is sent directly to the contract
     * @dev This allows users to send ETH without explicitly calling deposit()
     */
    receive() external payable {
        require(msg.value > 0, "no-eth");
        if (balance[msg.sender] == 0) {
            depositors.push(msg.sender);
        }
        balance[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }
}

