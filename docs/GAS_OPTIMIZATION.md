# Gas Optimization Analysis

This document outlines gas optimization considerations for the SimpleVault contract.

## Current Gas Costs (Estimated)

Based on Hardhat gas reporting:

- **Deployment**: ~1,200,000 gas
- **deposit()**: ~45,000 gas (first deposit), ~30,000 gas (subsequent)
- **withdraw()**: ~55,000 gas
- **withdrawFees()**: ~35,000 gas
- **emergencyWithdrawAll()**: ~21,000 + (n * 30,000) gas where n = number of depositors
- **transferOwnership()**: ~45,000 gas

*Note: Actual gas costs may vary based on network conditions and gas prices.*

## Optimization Opportunities

### 1. Packed Storage (Not Applicable)
- Current state variables are already efficiently packed
- `bool locked` could be packed with other variables, but minimal savings

### 2. Array Operations
- `depositors` array grows unbounded
- **Impact**: `emergencyWithdrawAll()` gas cost increases linearly
- **Mitigation**: Consider pagination or limiting depositor count

### 3. External Calls
- Using `call()` instead of `transfer()` or `send()`
- **Rationale**: `call()` is more gas-efficient and provides better error handling
- **Trade-off**: Requires explicit success checks

### 4. Event Optimization
- Events use `indexed` parameters where appropriate
- **Benefit**: Enables efficient filtering in off-chain applications

### 5. Loop Optimization
- `emergencyWithdrawAll()` uses cached length
- **Benefit**: Prevents reading from storage on each iteration

## Recommendations for Production

1. **Monitor Gas Costs**: Track gas usage as number of depositors grows
2. **Consider Batching**: Implement pagination for `emergencyWithdrawAll()` if needed
3. **Gas Price Monitoring**: Use gas price oracles for optimal transaction timing
4. **User Education**: Inform users about gas costs, especially for first deposits

## Future Optimizations

If gas optimization becomes critical, consider:

1. **Packed Structs**: Group related state variables
2. **Custom Errors**: Replace `require()` strings with custom errors (saves gas)
3. **Assembly**: Use inline assembly for critical operations (increases complexity)
4. **Storage Layout**: Optimize storage slot usage

## Testing Gas Usage

Run gas reports with Hardhat:

```bash
# Recommended: Use npm script (works on all platforms)
npm run test:gas

# Alternative: Direct command (platform-specific)
# On Linux/Mac:
REPORT_GAS=true npx hardhat test

# On Windows PowerShell:
$env:REPORT_GAS="true"; npx hardhat test

# On Windows CMD:
set REPORT_GAS=true && npx hardhat test
```

This will generate a `gas-report.txt` file showing gas usage for each function call in the test suite.

The gas reporter will show:
- Gas used per function call
- Average gas across all test calls
- Estimated USD cost (if configured with gas price)

### Example Output

```
·----------------------------------|----------------------------|-------------|-----------------------------·
|  Solidity version                ·  Method                   ·  Min        ·  Max                        │
·----------------------------------|----------------------------|-------------|-----------------------------·
|  SimpleVault.sol:SimpleVault     ·  deposit                  ·      45000  ·       45000                  │
|  SimpleVault.sol:SimpleVault     ·  withdraw                 ·      55000  ·       55000                  │
·----------------------------------|----------------------------|-------------|-----------------------------·
```



