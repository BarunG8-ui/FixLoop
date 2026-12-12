require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Role = require("../models/Role");

const grants = {
  principal: ["complaints:configure", "complaints:analytics"],
  department_head: ["complaints:analytics", "complaints:assign", "complaints:resolve"],
  anti_ragging_council: ["complaints:anti_ragging"],
};

async function seedComplaintRolePermissions() {
  try {
    if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing in .env");
    await connectDB();
    for (const [name, permissions] of Object.entries(grants)) {
      const result = await Role.updateOne(
        { name, isSystem: true, isActive: true },
        { $addToSet: { permissions: { $each: permissions } } },
        { runValidators: true }
      );
      if (!result.matchedCount) throw new Error(`Active system role not found: ${name}`);
      console.log(`Added complaint permissions for ${name}`);
    }
  } catch (error) {
    console.error("Complaint role permission update failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedComplaintRolePermissions();
