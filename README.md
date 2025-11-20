# SimpleVault

Fixed and audited SimpleVault smart contract for Hedera EVM testnet.

## Project Structure

```
.
├── contracts/
│   ├── SimpleVault.sol          # Fixed smart contract
│   └── test/
│       ├── ReentrancyAttacker.sol   # Test helper contract
│       └── FailingReceiver.sol      # Test helper contract
├── test/
│   └── SimpleVault.test.js      # Comprehensive test suite
├── scripts/
│   ├── deploy.js                # Deployment script
│   └── transferOwnership.js     # Ownership transfer script
├── hardhat.config.js            # Hardhat configuration
├── package.json                 # Node.js dependencies
├── docs/                        # Documentation
│   ├── AUDIT_REPORT.md          # Security audit report
│   ├── SECURITY.md              # Security considerations
│   ├── GAS_OPTIMIZATION.md      # Gas analysis
│   ├── PROJECT_SUMMARY.md       # Project overview
│   └── FEEDBACK_ANSWERS_01.md   # Code review Q&A
└── README.md                    # This file
```

## Prerequisites

Node.js v18+ and npm.

Create a `.env` file:
```env
PRIVATE_KEY=your_private_key_here
HEDERA_TESTNET_RPC_URL=https://testnet.hashio.io/api
VAULT_ADDRESS=0x...
NEW_OWNER=0x...
HEDERA_API_KEY=
```

## Installation

```bash
npm install
```

## Testing

```bash
npm test
npm run test:gas      # with gas reporting
npm run test:coverage # with coverage
```

## Deployment

Deploy to Hedera testnet:

```bash
npm run deploy:testnet
```

Save the contract address from the output.

To transfer ownership, update `.env` with `VAULT_ADDRESS` and `NEW_OWNER`, then:

```bash
npm run transfer:ownership
```

## Security

See [AUDIT_REPORT.md](./docs/AUDIT_REPORT.md) for vulnerabilities and fixes. Additional documentation:
- [SECURITY.md](./docs/SECURITY.md) - Security considerations
- [GAS_OPTIMIZATION.md](./docs/GAS_OPTIMIZATION.md) - Gas analysis
- [PROJECT_SUMMARY.md](./docs/PROJECT_SUMMARY.md) - Project overview
- [FEEDBACK_ANSWERS_01.md](./docs/FEEDBACK_ANSWERS_01.md) - Code review Q&A

Key fixes: replaced `tx.origin` with `msg.sender`, added reentrancy protection, input validation.

## Contract Functions

### User Functions
- `deposit()` - Deposit ETH into the vault
- `withdraw(uint256 amount)` - Withdraw funds (0.5% fee applies)

### Owner Functions
- `withdrawFees(address payable to)` - Withdraw collected fees
- `emergencyWithdrawAll()` - Emergency withdrawal for all depositors
- `transferOwnership(address newOwner)` - Transfer contract ownership

### View Functions
- `balance(address)` - Check user balance
- `collectedFees()` - Check total collected fees
- `getDepositorCount()` - Get number of depositors
- `getDepositor(uint256 index)` - Get depositor address at index

## Fee Structure

- Fee: 50 basis points (0.5%)
- Applied on withdrawals only
- Collected fees can be withdrawn by owner

## Example Usage

```solidity
// Deposit
vault.deposit{value: 1 ether}();

// Withdraw (0.5% fee deducted)
vault.withdraw(0.5 ether);

// Owner withdraws fees
vault.withdrawFees(payable(ownerAddress));
```


## Troubleshooting

### Common Issues

1. **"Insufficient funds"**
   - Ensure your account has enough HBAR for gas fees

2. **"not owner" error**
   - Verify you're using the correct private key
   - Check that the vault address is correct

3. **Transaction fails**
   - Check network connectivity
   - Verify RPC endpoint is correct
   - Ensure sufficient gas limit



