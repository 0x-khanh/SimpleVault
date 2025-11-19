const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

describe("SimpleVault", function () {
  // Fixture to deploy contract
  async function deploySimpleVaultFixture() {
    const [owner, user1, user2, attacker] = await ethers.getSigners();

    const SimpleVault = await ethers.getContractFactory("SimpleVault");
    const vault = await SimpleVault.deploy();

    return { vault, owner, user1, user2, attacker };
  }

  describe("Deployment", function () {
    it("Should set the right owner", async function () {
      const { vault, owner } = await loadFixture(deploySimpleVaultFixture);
      expect(await vault.owner()).to.equal(owner.address);
    });

    it("Should set fee percent to 50 basis points", async function () {
      const { vault } = await loadFixture(deploySimpleVaultFixture);
      expect(await vault.feePercent()).to.equal(50);
    });

    it("Should initialize with zero collected fees", async function () {
      const { vault } = await loadFixture(deploySimpleVaultFixture);
      expect(await vault.collectedFees()).to.equal(0);
    });
  });

  describe("Deposit", function () {
    it("Should allow users to deposit ETH", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      const depositAmount = ethers.parseEther("5");

      await expect(vault.connect(user1).deposit({ value: depositAmount }))
        .to.emit(vault, "Deposited")
        .withArgs(user1.address, depositAmount);

      expect(await vault.balance(user1.address)).to.equal(depositAmount);
      expect(await vault.getDepositorCount()).to.equal(1);
      expect(await vault.getDepositor(0)).to.equal(user1.address);
    });

    it("Should allow multiple users to deposit", async function () {
      const { vault, user1, user2 } = await loadFixture(deploySimpleVaultFixture);

      await vault.connect(user1).deposit({ value: ethers.parseEther("3") });
      await vault.connect(user2).deposit({ value: ethers.parseEther("4") });

      expect(await vault.balance(user1.address)).to.equal(ethers.parseEther("3"));
      expect(await vault.balance(user2.address)).to.equal(ethers.parseEther("4"));
      expect(await vault.getDepositorCount()).to.equal(2);
    });

    it("Should allow deposit via receive function", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      const depositAmount = ethers.parseEther("2");

      await expect(
        user1.sendTransaction({
          to: await vault.getAddress(),
          value: depositAmount,
        })
      ).to.not.be.reverted;

      expect(await vault.balance(user1.address)).to.equal(depositAmount);
    });

    it("Should revert when depositing zero amount", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      await expect(vault.connect(user1).deposit({ value: 0 }))
        .to.be.revertedWith("no-eth");
    });

    it("Should allow multiple deposits from same user", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);

      await vault.connect(user1).deposit({ value: ethers.parseEther("2") });
      await vault.connect(user1).deposit({ value: ethers.parseEther("3") });

      expect(await vault.balance(user1.address)).to.equal(ethers.parseEther("5"));
      expect(await vault.getDepositorCount()).to.equal(1); // Should still be 1
    });
  });

  describe("Withdraw", function () {
    it("Should allow users to withdraw with fee deduction", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      const depositAmount = ethers.parseEther("10");
      const withdrawAmount = ethers.parseEther("5");

      // Get balance before deposit
      const balanceBeforeDeposit = await ethers.provider.getBalance(user1.address);
      
      // Deposit and track gas
      const depositTx = await vault.connect(user1).deposit({ value: depositAmount });
      const depositReceipt = await depositTx.wait();
      const depositGasUsed = depositReceipt.gasUsed * depositReceipt.gasPrice;

      // Withdraw and track gas
      const withdrawTx = await vault.connect(user1).withdraw(withdrawAmount);
      const withdrawReceipt = await withdrawTx.wait();
      const withdrawGasUsed = withdrawReceipt.gasUsed * withdrawReceipt.gasPrice;

      const expectedFee = (withdrawAmount * 50n) / 10000n;
      const expectedPayout = withdrawAmount - expectedFee;

      // Verify contract state
      expect(await vault.balance(user1.address)).to.equal(depositAmount - withdrawAmount);
      expect(await vault.collectedFees()).to.equal(expectedFee);

      // Verify user balance accounting for all gas fees
      const finalBalance = await ethers.provider.getBalance(user1.address);
      const expectedFinalBalance = balanceBeforeDeposit - depositAmount - depositGasUsed + expectedPayout - withdrawGasUsed;
      expect(finalBalance).to.equal(expectedFinalBalance);
    });

    it("Should allow users to withdraw all funds", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      const depositAmount = ethers.parseEther("10");

      await vault.connect(user1).deposit({ value: depositAmount });
      await vault.connect(user1).withdraw(depositAmount);

      expect(await vault.balance(user1.address)).to.equal(0);
    });

    it("Should revert when withdrawing more than balance", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      await vault.connect(user1).deposit({ value: ethers.parseEther("5") });

      await expect(vault.connect(user1).withdraw(ethers.parseEther("10")))
        .to.be.revertedWith("insufficient");
    });

    it("Should revert when withdrawing zero amount", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      await vault.connect(user1).deposit({ value: ethers.parseEther("5") });

      await expect(vault.connect(user1).withdraw(0))
        .to.be.revertedWith("zero amount");
    });

    it("Should calculate fees correctly", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      await vault.connect(user1).deposit({ value: ethers.parseEther("100") });
      await vault.connect(user1).withdraw(ethers.parseEther("100"));

      // 100 ether * 50 / 10000 = 0.5 ether
      expect(await vault.collectedFees()).to.equal(ethers.parseEther("0.5"));
    });

    it("Should emit Withdrawn and FeeTaken events", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      const depositAmount = ethers.parseEther("10");
      const withdrawAmount = ethers.parseEther("5");

      await vault.connect(user1).deposit({ value: depositAmount });

      const expectedFee = (withdrawAmount * 50n) / 10000n;
      const expectedPayout = withdrawAmount - expectedFee;

      await expect(vault.connect(user1).withdraw(withdrawAmount))
        .to.emit(vault, "FeeTaken")
        .withArgs(user1.address, expectedFee)
        .and.to.emit(vault, "Withdrawn")
        .withArgs(user1.address, expectedPayout);
    });
  });

  describe("Reentrancy Protection", function () {
    it("Should prevent reentrancy attacks", async function () {
      const { vault, attacker } = await loadFixture(deploySimpleVaultFixture);

      // Deploy attacker contract
      const ReentrancyAttacker = await ethers.getContractFactory("ReentrancyAttacker");
      const attackerContract = await ReentrancyAttacker.deploy(await vault.getAddress());

      const attackAmount = ethers.parseEther("10");
      await attacker.sendTransaction({
        to: await attackerContract.getAddress(),
        value: attackAmount,
      });

      // The attack will attempt reentrancy
      // Flow: attack() -> deposit() -> withdraw() -> call() -> receive() -> withdraw() (blocked by nonReentrant)
      // When the reentrant withdraw() is blocked, it reverts with "reentrant call"
      // This causes the receive() to revert, which causes the call() to return false
      // Which causes the require(success) to revert with "transfer-failed"
      // The entire transaction reverts, so balance should remain unchanged
      await expect(attackerContract.attack({ value: attackAmount }))
        .to.be.reverted;

      // Verify reentrancy guard worked
      // The attack() function does deposit() then withdraw() in the same transaction
      // When withdraw() reverts due to reentrancy protection, the entire transaction reverts
      // So the deposit is also reverted - balance should be 0
      const balanceAfter = await vault.balance(await attackerContract.getAddress());
      expect(balanceAfter).to.equal(0);
      
      // No fees should be collected because the withdrawal transaction reverted
      const feesAfter = await vault.collectedFees();
      expect(feesAfter).to.equal(0);
    });
  });

  describe("Fee Withdrawal", function () {
    it("Should allow owner to withdraw fees", async function () {
      const { vault, owner, user1 } = await loadFixture(deploySimpleVaultFixture);
      const feeRecipient = ethers.Wallet.createRandom().address;

      await vault.connect(user1).deposit({ value: ethers.parseEther("10") });
      await vault.connect(user1).withdraw(ethers.parseEther("10"));

      const fees = await vault.collectedFees();
      expect(fees).to.be.gt(0);

      const initialBalance = await ethers.provider.getBalance(feeRecipient);
      await vault.connect(owner).withdrawFees(feeRecipient);

      expect(await vault.collectedFees()).to.equal(0);
      expect(await ethers.provider.getBalance(feeRecipient)).to.equal(initialBalance + fees);
    });

    it("Should revert when non-owner tries to withdraw fees", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      await vault.connect(user1).deposit({ value: ethers.parseEther("10") });
      await vault.connect(user1).withdraw(ethers.parseEther("10"));

      await expect(vault.connect(user1).withdrawFees(user1.address))
        .to.be.revertedWith("not owner");
    });

    it("Should revert when withdrawing fees to zero address", async function () {
      const { vault, owner, user1 } = await loadFixture(deploySimpleVaultFixture);
      await vault.connect(user1).deposit({ value: ethers.parseEther("10") });
      await vault.connect(user1).withdraw(ethers.parseEther("10"));

      await expect(vault.connect(owner).withdrawFees(ethers.ZeroAddress))
        .to.be.revertedWith("zero address");
    });

    it("Should revert when no fees to withdraw", async function () {
      const { vault, owner } = await loadFixture(deploySimpleVaultFixture);
      const feeRecipient = ethers.Wallet.createRandom().address;

      await expect(vault.connect(owner).withdrawFees(feeRecipient))
        .to.be.revertedWith("no-fees");
    });
  });

  describe("Emergency Withdraw", function () {
    it("Should allow owner to emergency withdraw all funds", async function () {
      const { vault, owner, user1, user2 } = await loadFixture(deploySimpleVaultFixture);

      await vault.connect(user1).deposit({ value: ethers.parseEther("5") });
      await vault.connect(user2).deposit({ value: ethers.parseEther("3") });

      const user1BalanceBefore = await ethers.provider.getBalance(user1.address);
      const user2BalanceBefore = await ethers.provider.getBalance(user2.address);

      await vault.connect(owner).emergencyWithdrawAll();

      expect(await vault.balance(user1.address)).to.equal(0);
      expect(await vault.balance(user2.address)).to.equal(0);
      expect(await vault.getDepositorCount()).to.equal(0);

      const user1BalanceAfter = await ethers.provider.getBalance(user1.address);
      const user2BalanceAfter = await ethers.provider.getBalance(user2.address);

      expect(user1BalanceAfter).to.be.gt(user1BalanceBefore);
      expect(user2BalanceAfter).to.be.gt(user2BalanceBefore);
    });

    it("Should revert when non-owner tries emergency withdraw", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      await vault.connect(user1).deposit({ value: ethers.parseEther("5") });

      await expect(vault.connect(user1).emergencyWithdrawAll())
        .to.be.revertedWith("not owner");
    });

    it("Should handle failed transfers gracefully", async function () {
      const { vault, owner, user1 } = await loadFixture(deploySimpleVaultFixture);

      // Deploy failing receiver contract
      const FailingReceiver = await ethers.getContractFactory("FailingReceiver");
      const failingReceiver = await FailingReceiver.deploy();
      await failingReceiver.setShouldRevert(true);

      const failingReceiverAddress = await failingReceiver.getAddress();
      await failingReceiver.depositToVault(await vault.getAddress(), { value: ethers.parseEther("5") });
      await vault.connect(user1).deposit({ value: ethers.parseEther("3") });

      await vault.connect(owner).emergencyWithdrawAll();

      // Failing receiver's balance should be restored
      expect(await vault.balance(failingReceiverAddress)).to.equal(ethers.parseEther("5"));
      // User1's balance should be cleared
      expect(await vault.balance(user1.address)).to.equal(0);
      // Depositors array should be cleared
      expect(await vault.getDepositorCount()).to.equal(0);
    });
  });

  describe("Ownership", function () {
    it("Should allow owner to transfer ownership", async function () {
      const { vault, owner } = await loadFixture(deploySimpleVaultFixture);
      const newOwner = ethers.Wallet.createRandom().address;

      await expect(vault.connect(owner).transferOwnership(newOwner))
        .to.emit(vault, "OwnershipTransferred")
        .withArgs(owner.address, newOwner);

      expect(await vault.owner()).to.equal(newOwner);
    });

    it("Should revert when non-owner tries to transfer ownership", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      const newOwner = ethers.Wallet.createRandom().address;

      await expect(vault.connect(user1).transferOwnership(newOwner))
        .to.be.revertedWith("not owner");
    });

    it("Should revert when transferring to zero address", async function () {
      const { vault, owner } = await loadFixture(deploySimpleVaultFixture);

      await expect(vault.connect(owner).transferOwnership(ethers.ZeroAddress))
        .to.be.revertedWith("zero");
    });
  });

  describe("Edge Cases", function () {
    it("Should handle multiple users and withdrawals", async function () {
      const { vault, user1, user2 } = await loadFixture(deploySimpleVaultFixture);

      await vault.connect(user1).deposit({ value: ethers.parseEther("10") });
      await vault.connect(user2).deposit({ value: ethers.parseEther("10") });

      await vault.connect(user1).withdraw(ethers.parseEther("5"));
      await vault.connect(user2).withdraw(ethers.parseEther("3"));

      expect(await vault.balance(user1.address)).to.equal(ethers.parseEther("5"));
      expect(await vault.balance(user2.address)).to.equal(ethers.parseEther("7"));
      expect(await vault.collectedFees()).to.be.gt(0);
    });

    it("Should revert when getting depositor out of bounds", async function () {
      const { vault } = await loadFixture(deploySimpleVaultFixture);

      await expect(vault.getDepositor(0))
        .to.be.revertedWith("index out of bounds");
    });

    it("Should maintain invariant: total balance equals contract balance", async function () {
      const { vault, user1, user2 } = await loadFixture(deploySimpleVaultFixture);

      await vault.connect(user1).deposit({ value: ethers.parseEther("5") });
      await vault.connect(user2).deposit({ value: ethers.parseEther("3") });

      const totalBalance =
        (await vault.balance(user1.address)) +
        (await vault.balance(user2.address)) +
        (await vault.collectedFees());

      const contractBalance = await ethers.provider.getBalance(await vault.getAddress());
      expect(totalBalance).to.equal(contractBalance);
    });

    it("Should calculate fees correctly (invariant test)", async function () {
      const { vault, user1 } = await loadFixture(deploySimpleVaultFixture);
      await vault.connect(user1).deposit({ value: ethers.parseEther("100") });
      await vault.connect(user1).withdraw(ethers.parseEther("50"));

      // Fee should be exactly 0.5% = 50/10000
      const expectedFee = (ethers.parseEther("50") * 50n) / 10000n;
      expect(await vault.collectedFees()).to.equal(expectedFee);
      expect(await vault.collectedFees()).to.equal(ethers.parseEther("0.25"));
    });
  });

  describe("Integration", function () {
    it("Should handle complete workflow", async function () {
      const { vault, owner, user1, user2 } = await loadFixture(deploySimpleVaultFixture);
      const feeRecipient = ethers.Wallet.createRandom().address;

      // Multiple users deposit
      await vault.connect(user1).deposit({ value: ethers.parseEther("10") });
      await vault.connect(user2).deposit({ value: ethers.parseEther("15") });

      expect(await vault.getDepositorCount()).to.equal(2);
      expect(await ethers.provider.getBalance(await vault.getAddress())).to.equal(ethers.parseEther("25"));

      // Users withdraw
      await vault.connect(user1).withdraw(ethers.parseEther("5"));
      await vault.connect(user2).withdraw(ethers.parseEther("10"));

      // Owner collects fees
      const fees = await vault.collectedFees();
      expect(fees).to.be.gt(0);

      await vault.connect(owner).withdrawFees(feeRecipient);

      expect(await vault.collectedFees()).to.equal(0);
      expect(await ethers.provider.getBalance(feeRecipient)).to.equal(fees);
    });
  });
});

