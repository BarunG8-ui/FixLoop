
require("dotenv").config();

const mongoose = require("mongoose");

const connectDB = require("../config/db");
const Role = require("../models/Role");

const {
  ROLE_PERMISSIONS,
  ALL_PERMISSIONS,
} = require("../config/permissions");

const { USER_ROLES } = require("../models/User");

const descriptions = {
  admin: "Full system administrator access.",
  principal: "Institution-level administration.",
  department_head: "Department management and oversight.",
  teacher: "Teaching and academic activities.",
  staff: "General institutional staff access.",
  student: "Student portal access.",
  event_coordinator: "Campus event management.",
  anti_ragging_council: "Anti-ragging complaint management.",
  sqa_officer: "Software quality audits, compliance monitoring and quality reporting.",
};

const formatLabel = (name) => name === "admin" ? "Super Admin" :
  name
    .split("_")
    .map(
      (word) =>
        word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");

async function seedRoles() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is missing in .env");
    }

    await connectDB();

    console.log("\nStarting FixLoop role seeding...\n");

    let created = 0;
    let updated = 0;

    for (const roleName of USER_ROLES) {
      const permissions = ROLE_PERMISSIONS[roleName];

      if (!Array.isArray(permissions)) {
        throw new Error(
          `No permission configuration found for ${roleName}`
        );
      }

      if (roleName !== "admin" && permissions.includes("*")) {
        throw new Error(`Wildcard permissions are reserved for admin; found on ${roleName}`);
      }

      const invalidPermissions = permissions.filter(
        (permission) =>
          permission !== "*" &&
          !ALL_PERMISSIONS.includes(permission)
      );

      if (invalidPermissions.length > 0) {
        throw new Error(
          `Invalid permissions for ${roleName}: ${invalidPermissions.join(", ")}`
        );
      }

      const existingRole = await Role.findOne({
        name: roleName,
      });

      const roleData = {
        label: formatLabel(roleName),
        description:
          descriptions[roleName] || "System role.",
        permissions,
        isSystem: true,
        isActive: true,
      };

      if (existingRole) {
        Object.assign(existingRole, roleData);

        await existingRole.save();

        updated++;

        console.log(`UPDATED: ${roleName}`);
      } else {
        await Role.create({
          name: roleName,
          ...roleData,
        });

        created++;

        console.log(`CREATED: ${roleName}`);
      }
    }

    const totalRoles = await Role.countDocuments({
      isActive: true,
    });

    console.log("\n================================");
    console.log("ROLE SEEDING COMPLETED");
    console.log("================================");
    console.log(`Created: ${created}`);
    console.log(`Updated: ${updated}`);
    console.log(`Active roles: ${totalRoles}`);
    console.log(`Available permissions: ${ALL_PERMISSIONS.length}`);
    console.log("================================\n");

  } catch (error) {
    console.error("\nROLE SEEDING FAILED:");
    console.error(error);

    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
  }
}

seedRoles();
