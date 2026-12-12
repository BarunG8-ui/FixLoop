
require("dotenv").config();

const mongoose = require("mongoose");
const readline = require("readline");
const User = require("../src/models/User");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const ask = (question) =>
  new Promise((resolve) => rl.question(question, resolve));

async function createAdmin() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("\nFixLoop Administrator Provisioning\n");

    // Prevent duplicate administrator creation.
    const existingAdmin = await User.findOne({
      roles: "admin",
    }).select("email roles accountStatus");

    if (existingAdmin) {
      console.log("An administrator already exists.");
      console.log("Email:", existingAdmin.email);
      console.log("Status:", existingAdmin.accountStatus);
      console.log("No changes were made.");
      return;
    }

    const firstName = (await ask("First name: ")).trim();
    const lastName = (await ask("Last name: ")).trim();
    const email = (await ask("Admin email: "))
      .trim()
      .toLowerCase();

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (
      firstName.length < 2 ||
      firstName.length > 50 ||
      lastName.length < 1 ||
      lastName.length > 50 ||
      !emailPattern.test(email)
    ) {
      throw new Error("Invalid administrator details.");
    }

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      throw new Error(
        "This email already belongs to another account. No changes made."
      );
    }

    const password = process.env.FIXLOOP_ADMIN_PASSWORD;

    if (
      typeof password !== "string" ||
      password.length < 12 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      throw new Error(
        "Provide an administrator password of 12–72 UTF-8 bytes."
      );
    }

    const admin = await User.create({
      firstName,
      lastName,
      email,
      password,
      roles: ["admin"],
      accountStatus: "active",
      emailVerified: true,
    });

    console.log("\nAdministrator created successfully!");
    console.log("Email:", admin.email);
    console.log("Role:", admin.roles.join(", "));
    console.log("Status:", admin.accountStatus);

  } catch (error) {
    console.error("\nAdministrator setup failed:", error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
}

createAdmin();
