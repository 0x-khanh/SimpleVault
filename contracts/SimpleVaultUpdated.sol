// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title SimpleVaultUpdated
 * @notice Updated version of SimpleVault with improved security and functionality
 * @dev Implements all recommended improvements from code review:
 *      - Two-step ownership transfer
 *      - Pause functionality
 *      - Fee setter with maximum cap
 *      - Reentrancy guard on withdrawFees
 *      - Events for all critical operations
 *      - Gas limits on external calls
 *      - Depositor array cleanup
 *      - Paginated emergency withdrawal
 * @author Smart Contract Engineer - Khanh Nguyen
 */
contract SimpleVaultUpdated {
    address public owner;
    address public pendingOwner;
    uint256 public feePercent;
    uint256 public collectedFees;
    mapping(address => uint256) public balance;
    address[] public depositors;
    bool private locked;
    
    bool public depositPaused;
    bool public withdrawPaused;
    
    uint256 public constant MAX_FEE_PERCENT = 1000; // 10% maximum

    event Deposited(address indexed who, uint256 amount);
    event Withdrawn(address indexed who, uint256 amount);
    event FeeTaken(address indexed by, uint256 fee);
    event OwnershipProposed(address indexed previousOwner, address indexed proposedOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event FeesWithdrawn(address indexed to, uint256 amount);
    event EmergencyWithdrawn(address indexed depositor, uint256 amount);
    event FeePercentUpdated(uint256 oldFee, uint256 newFee);
    event DepositsPaused();
    event DepositsUnpaused();
    event WithdrawalsPaused();
    event WithdrawalsUnpaused();

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    modifier nonReentrant() {
        require(!locked, "reentrant call");
        locked = true;
        _;
        locked = false;
    }

    modifier whenDepositsNotPaused() {
        require(!depositPaused, "deposits paused");
        _;
    }

    modifier whenWithdrawalsNotPaused() {
        require(!withdrawPaused, "withdrawals paused");
        _;
    }

    constructor() {
        owner = msg.sender;
        feePercent = 50; // 50 basis points = 0.5%
    }

    function deposit() public payable whenDepositsNotPaused {
        require(msg.value > 0, "no-eth");
        if (balance[msg.sender] == 0) {
            depositors.push(msg.sender);
        }
        balance[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    function withdraw(uint256 amount) external nonReentrant whenWithdrawalsNotPaused {
        require(balance[msg.sender] >= amount, "insufficient");
        require(amount > 0, "zero amount");
        
        balance[msg.sender] -= amount;
        
        uint256 fee = (amount * feePercent) / 10000;
        uint256 payout = amount - fee;
        collectedFees += fee;
        
        emit FeeTaken(msg.sender, fee);
        emit Withdrawn(msg.sender, payout);
        
        // Use transfer for gas limit protection (2300 gas, reverts on failure)
        payable(msg.sender).transfer(payout);
        
        // Clean up depositor array if balance is now zero
        if (balance[msg.sender] == 0) {
            _removeDepositor(msg.sender);
        }
    }

    function withdrawFees(address payable to) external onlyOwner nonReentrant {
        require(collectedFees > 0, "no-fees");
        require(to != address(0), "zero address");
        uint256 amt = collectedFees;
        collectedFees = 0;
        to.transfer(amt);
        emit FeesWithdrawn(to, amt);
    }

    /**
     * @notice Emergency withdrawal with pagination to prevent DoS
     * @param startIndex Starting index in depositors array
     * @param endIndex Ending index (exclusive) in depositors array
     * @dev Can be called multiple times with different ranges to process all depositors
     */
    function emergencyWithdrawAll(uint256 startIndex, uint256 endIndex) external onlyOwner nonReentrant {
        require(startIndex < depositors.length, "start out of bounds");
        require(endIndex <= depositors.length, "end out of bounds");
        require(startIndex < endIndex, "invalid range");
        
        uint256 actualEnd = endIndex > depositors.length ? depositors.length : endIndex;
        
        for (uint i = startIndex; i < actualEnd; ++i) {
            address depositor = depositors[i];
            uint256 bal = balance[depositor];
            if (bal > 0) {
                balance[depositor] = 0;
                // Use call with gas limit for better control
                (bool ok, ) = payable(depositor).call{value: bal, gas: 5000}("");
                if (ok) {
                    emit EmergencyWithdrawn(depositor, bal);
                } else {
                    // Revert balance if transfer fails
                    balance[depositor] = bal;
                }
            }
        }
        
        // Clean up zero-balance depositors in the processed range
        _cleanupDepositors(startIndex, actualEnd);
    }

    /**
     * @notice Propose a new owner (first step of two-step transfer)
     * @param newOwner Address of the proposed new owner
     */
    function proposeOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "zero address");
        require(newOwner != owner, "same owner");
        require(newOwner != pendingOwner, "already proposed");
        pendingOwner = newOwner;
        emit OwnershipProposed(owner, newOwner);
    }

    /**
     * @notice Accept ownership (second step of two-step transfer)
     * @dev Can only be called by the pending owner
     */
    function acceptOwnership() external {
        require(msg.sender == pendingOwner, "not pending owner");
        address oldOwner = owner;
        owner = pendingOwner;
        pendingOwner = address(0);
        emit OwnershipTransferred(oldOwner, owner);
    }

    /**
     * @notice Set the fee percentage
     * @param newFeePercent New fee percentage in basis points (max 1000 = 10%)
     */
    function setFeePercent(uint256 newFeePercent) external onlyOwner {
        require(newFeePercent <= MAX_FEE_PERCENT, "fee too high");
        uint256 oldFee = feePercent;
        feePercent = newFeePercent;
        emit FeePercentUpdated(oldFee, newFeePercent);
    }

    function pauseDeposits() external onlyOwner {
        require(!depositPaused, "already paused");
        depositPaused = true;
        emit DepositsPaused();
    }

    function unpauseDeposits() external onlyOwner {
        require(depositPaused, "not paused");
        depositPaused = false;
        emit DepositsUnpaused();
    }

    function pauseWithdrawals() external onlyOwner {
        require(!withdrawPaused, "already paused");
        withdrawPaused = true;
        emit WithdrawalsPaused();
    }

    function unpauseWithdrawals() external onlyOwner {
        require(withdrawPaused, "not paused");
        withdrawPaused = false;
        emit WithdrawalsUnpaused();
    }

    function getDepositorCount() external view returns (uint256) {
        return depositors.length;
    }

    function getDepositor(uint256 index) external view returns (address) {
        require(index < depositors.length, "index out of bounds");
        return depositors[index];
    }

    /**
     * @notice Clean up zero-balance depositors from the array
     * @dev Can be called by anyone to help maintain the array
     */
    function cleanupDepositors() external {
        _cleanupDepositors(0, depositors.length);
    }

    /**
     * @notice Fallback function that calls deposit()
     * @dev Refactored to call deposit() to avoid code duplication
     */
    receive() external payable {
        deposit();
    }

    /**
     * @notice Remove a specific depositor from the array
     * @param depositor Address to remove
     * @dev Internal function used when balance reaches zero
     */
    function _removeDepositor(address depositor) private {
        uint256 length = depositors.length;
        for (uint i = 0; i < length; ++i) {
            if (depositors[i] == depositor) {
                depositors[i] = depositors[length - 1];
                depositors.pop();
                break;
            }
        }
    }

    /**
     * @notice Clean up zero-balance depositors in a specific range
     * @param startIndex Starting index
     * @param endIndex Ending index (exclusive)
     * @dev Removes all depositors with zero balance in the given range
     */
    function _cleanupDepositors(uint256 startIndex, uint256 endIndex) private {
        uint256 i = startIndex;
        while (i < endIndex && i < depositors.length) {
            if (balance[depositors[i]] == 0) {
                // Move last element to current position and pop
                depositors[i] = depositors[depositors.length - 1];
                depositors.pop();
                // Don't increment i, check the same position again
                if (endIndex > depositors.length) {
                    endIndex = depositors.length;
                }
            } else {
                i++;
            }
        }
    }
}

