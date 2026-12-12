
const mongoose = require("mongoose");
const readline = require("node:readline/promises");
const { stdin: input, stdout: output } = require("node:process");
const User = require("../src/models/User");

const EMAIL = "1at24cs040@atria.edu";

async function main() {
  const rl = readline.createInterface({ input, output });

  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is not configured.");
    }

    await mongoose.connect(process.env.MONGODB_URI);

    const user = await User.findOne({ email: EMAIL }).select("+password");

    if (!user) {
      throw new Error("Account not found.");
    }

    console.log("\nAccount:", user.email);
    console.log("Current role:", user.roles.join(", "));
    console.log("Current status:", user.accountStatus);

    if (user.accountStatus !== "active" || !user.emailVerified) {
      throw new Error("Account must be active and email verified.");
    }

    const confirmation = await rl.question(
      "\nType RESET to confirm this password reset: "
    );

    if (confirmation !== "RESET") {
      console.log("Password reset cancelled.");
      return;
    }

    const password = await rl.question("Enter new password: ");
    const confirmPassword = await rl.question("Confirm new password: ");

    if (password !== confirmPassword) {
      throw new Error("Passwords do not match.");
    }

    if (
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      throw new Error("Password must be at least 8 characters and at most 72 UTF-8 bytes.");
    }

    user.password = password;
    user.tokenVersion = (user.tokenVersion || 0) + 1;

    await user.save();

    console.log("\nPassword reset successfully.");
    console.log("Account:", user.email);
    console.log("Role:", user.roles.join(", "));
    console.log("Status:", user.accountStatus);
    console.log("Existing sessions invalidated.");
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error("\nRecovery failed:", error.message);
  process.exitCode = 1;
});
