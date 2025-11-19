const hre = require("hardhat");

async function main() {
  console.log("==========================================");
  console.log("Transferring Ownership of SimpleVault");
  console.log("==========================================");

  // Get environment variables
  const vaultAddress = process.env.VAULT_ADDRESS;
  const newOwner = process.env.NEW_OWNER;

  if (!vaultAddress) {
    throw new Error("VAULT_ADDRESS environment variable is not set");
  }

  if (!newOwner) {
    throw new Error("NEW_OWNER environment variable is not set");
  }

  // Validate addresses
  if (vaultAddress === hre.ethers.ZeroAddress) {
    throw new Error("Invalid vault address");
  }

  if (newOwner === hre.ethers.ZeroAddress) {
    throw new Error("Invalid new owner address");
  }

  // Get signer
  const [owner] = await hre.ethers.getSigners();
  const ownerAddress = await owner.getAddress();

  if (newOwner.toLowerCase() === ownerAddress.toLowerCase()) {
    throw new Error("New owner cannot be current owner");
  }

  console.log("Vault address:", vaultAddress);
  console.log("Current owner:", ownerAddress);
  console.log("New owner:", newOwner);
  console.log("");

  // Get contract instance
  const SimpleVault = await hre.ethers.getContractFactory("SimpleVault");
  const vault = SimpleVault.attach(vaultAddress);

  // Verify current owner
  const currentOwner = await vault.owner();
  if (currentOwner.toLowerCase() !== ownerAddress.toLowerCase()) {
    throw new Error("Caller is not the current owner");
  }
  console.log("[OK] Current ownership verified");
  console.log("");

  // Transfer ownership
  console.log("Transferring ownership...");
  const tx = await vault.transferOwnership(newOwner);
  const receipt = await tx.wait();

  // Verify transfer
  const verifiedNewOwner = await vault.owner();
  if (verifiedNewOwner.toLowerCase() !== newOwner.toLowerCase()) {
    throw new Error("Ownership transfer failed");
  }

  if (verifiedNewOwner.toLowerCase() === ownerAddress.toLowerCase()) {
    throw new Error("Ownership not changed");
  }

  console.log("==========================================");
  console.log("Ownership Transfer Successful!");
  console.log("==========================================");
  console.log("Previous owner:", ownerAddress);
  console.log("New owner:", verifiedNewOwner);
  console.log("Transaction hash:", receipt.hash);
  console.log("Gas used:", receipt.gasUsed.toString());
  console.log("");
  console.log("[OK] Ownership transfer verified on-chain");
  console.log("==========================================");
}

main()
  .then(() => {
    console.log("\nOwnership transfer completed successfully!");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\nOwnership transfer failed:", error);
    process.exit(1);
  });

