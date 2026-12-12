require("dotenv").config();
const mongoose = require("mongoose");
const Role = require("../src/models/Role");
const User = require("../src/models/User");
const { ALL_PERMISSIONS } = require("../src/config/permissions");

const EXPECTED_SYSTEM_ROLES = [
  "admin", "principal", "department_head", "teacher", "staff", "student",
  "event_coordinator", "anti_ragging_council",
];
const checks = [];
function check(label, ok, detail = "") {
  checks.push({ label, ok: Boolean(ok), detail });
}

(async () => {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing");
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const [roles, users] = await Promise.all([
    Role.find({}).lean(),
    User.find({}).select("firstName lastName email roles accountStatus").lean(),
  ]);
  const byName = new Map(roles.map((role) => [role.name, role]));
  const adminsNamed = roles.filter((role) => role.name === "admin");
  const canonical = adminsNamed.filter((role) => role.isSystem === true && role.isActive === true && Array.isArray(role.permissions) && role.permissions.length === 1 && role.permissions[0] === "*");

  check("Exactly one canonical Admin (and one role named admin)", canonical.length === 1 && adminsNamed.length === 1, `canonical=${canonical.length}; name=admin=${adminsNamed.length}`);
  check("All eight expected system roles exist", EXPECTED_SYSTEM_ROLES.every((name) => byName.get(name)?.isSystem === true), EXPECTED_SYSTEM_ROLES.filter((name) => byName.get(name)?.isSystem !== true).join(", ") || "all present");
  const nonAdminWildcards = roles.filter((role) => role.name !== "admin" && Array.isArray(role.permissions) && role.permissions.includes("*"));
  check("No non-Admin role contains wildcard permission", nonAdminWildcards.length === 0, nonAdminWildcards.map((role) => role.name).join(", ") || "none");
  const invalidPermissionRoles = roles.filter((role) => !Array.isArray(role.permissions) || new Set(role.permissions).size !== role.permissions.length || role.permissions.some((permission) => permission !== "*" && !ALL_PERMISSIONS.includes(permission)) || (role.name === "admin" && !(role.isSystem === true && role.permissions.length === 1 && role.permissions[0] === "*")));
  check("Every role has a valid, unique permission array", invalidPermissionRoles.length === 0, invalidPermissionRoles.map((role) => role.name).join(", ") || `${roles.length} roles checked against ${ALL_PERMISSIONS.length} permissions`);
  check("Exactly four existing users found", users.length === 4, `found ${users.length}`);
  const badUsers = [];
  for (const user of users) {
    if (!Array.isArray(user.roles) || user.roles.length === 0 || new Set(user.roles).size !== user.roles.length) {
      badUsers.push(`${user.email}: invalid/empty roles`);
      continue;
    }
    for (const name of user.roles) {
      const role = byName.get(name);
      if (!role) badUsers.push(`${user.email}: missing role ${name}`);
      else if (role.isActive !== true) badUsers.push(`${user.email}: inactive role ${name}`);
    }
  }
  check("All user role assignments exist and are active", badUsers.length === 0, badUsers.join("; ") || `${users.length} users checked`);
  check("Role identifiers match application role-name constraints", roles.every((role) => typeof role.name === "string" && /^[a-z][a-z0-9_]{1,39}$/.test(role.name)), roles.filter((role) => typeof role.name !== "string" || !/^[a-z][a-z0-9_]{1,39}$/.test(role.name)).map((role) => String(role.name)).join(", ") || "all valid");

  console.log("\nFixLoop RBAC database verification (read-only)");
  for (const item of checks) console.log(`${item.ok ? "PASS" : "FAIL"}  ${item.label}${item.detail ? ` — ${item.detail}` : ""}`);
  const failed = checks.filter((item) => !item.ok).length;
  console.log(`\n${checks.length - failed}/${checks.length} checks passed; ${failed} failed.`);
  process.exitCode = failed ? 1 : 0;
})().catch((error) => {
  console.error("RBAC verification could not complete:", error.message);
  process.exitCode = 2;
}).finally(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});
