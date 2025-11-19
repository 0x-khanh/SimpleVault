const hre = require("hardhat");

async function main() {
  console.log("==========================================");
  console.log("Deploying SimpleVault to Hedera Testnet");
  console.log("==========================================");

  // Get deployer account
  const [deployer] = await hre.ethers.getSigners();
  const deployerAddress = await deployer.getAddress();

  console.log("Deployer address:", deployerAddress);
  console.log("Network:", hre.network.name);
  console.log("");

  // Check balance
  const balance = await hre.ethers.provider.getBalance(deployerAddress);
  console.log("Account balance:", hre.ethers.formatEther(balance), "ETH");
  console.log("");

  // Validate deployer
  if (deployerAddress === hre.ethers.ZeroAddress) {
    throw new Error("Invalid deployer address");
  }

  // Deploy contract
  console.log("Deploying SimpleVault...");
  const SimpleVault = await hre.ethers.getContractFactory("SimpleVault");
  const vault = await SimpleVault.deploy();

  await vault.waitForDeployment();
  const vaultAddress = await vault.getAddress();

  // Verify deployment
  if (vaultAddress === hre.ethers.ZeroAddress) {
    throw new Error("Deployment failed");
  }

  const owner = await vault.owner();
  if (owner !== deployerAddress) {
    throw new Error("Owner mismatch");
  }

  const feePercent = await vault.feePercent();

  console.log("==========================================");
  console.log("Deployment Successful!");
  console.log("==========================================");
  console.log("Contract address:", vaultAddress);
  console.log("Owner:", owner);
  console.log("Fee Percent:", feePercent.toString(), "basis points (0.5%)");
  console.log("");
  console.log("Next steps:");
  console.log("1. Verify contract on HashScan");
  console.log("2. Update .env with VAULT_ADDRESS=", vaultAddress);
  console.log("3. Run transferOwnership script");
  console.log("==========================================");

  return vaultAddress;
}

main()
  .then((address) => {
    console.log("\nDeployment completed successfully!");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\nDeployment failed:", error);
    process.exit(1);
  });

