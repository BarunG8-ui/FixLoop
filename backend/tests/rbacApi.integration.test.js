// Real MongoDB + Express integration checks. Opt in with RBAC_INTEGRATION=1.
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");

const enabled = process.env.RBAC_INTEGRATION === "1";
test("RBAC real MongoDB/API authorization integration", { skip: !enabled }, async () => {
  require("dotenv").config();
  assert.ok(process.env.MONGODB_URI, "MONGODB_URI must be set");
  const secret = process.env.RBAC_TEST_JWT_SECRET || crypto.randomBytes(48).toString("hex");
  process.env.JWT_SECRET = secret;
  const Role = require("../src/models/Role");
  const User = require("../src/models/User");
  const { ALL_PERMISSIONS } = require("../src/config/permissions");
  const app = require("../src/app");
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const server = app.listen(0, "127.0.0.1");
  const createdUsers = [];
  const createdRoles = [];
  const prefix = `rbac_it_${crypto.randomBytes(5).toString("hex")}`;
  const origin = await new Promise((resolve) => server.once("listening", () => resolve(`http://127.0.0.1:${server.address().port}`)));
  const name = (suffix) => `${prefix}_${suffix}`;
  const makeUser = async (suffix, roles) => {
    const user = await User.create({ firstName: "RBAC", lastName: suffix, email: `${name(suffix)}@example.invalid`, password: "Integration-test-only-42!", roles, accountStatus: "active" });
    createdUsers.push(user._id);
    return user;
  };
  const tokenFor = (user, extra = {}) => jwt.sign({ roles: user.roles, tokenVersion: user.tokenVersion ?? 0, ...extra }, secret, { subject: user._id.toString(), expiresIn: "10m", issuer: "fixloop-api", audience: "fixloop-client", algorithm: "HS256" });
  const call = async (path, token) => fetch(`${origin}${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  try {
    const canonicalAdmin = await Role.findCanonicalAdmin();
    assert.ok(canonicalAdmin, "canonical active Admin role must exist");
    for (const roleName of ["student", "teacher", "staff"]) assert.ok(await Role.exists({ name: roleName, isActive: true }), `active ${roleName} role must exist`);

    const custom = await Role.create({ name: name("custom"), label: "RBAC Integration Custom", isSystem: false, isActive: true, permissions: ["users:manage_roles"] });
    createdRoles.push(custom._id);
    const inactive = await Role.create({ name: name("inactive"), label: "RBAC Integration Inactive", isSystem: false, isActive: false, permissions: ["settings:update"] });
    createdRoles.push(inactive._id);
    const admin = await makeUser("admin", ["admin"]);
    const student = await makeUser("student", ["student"]);
    const teacher = await makeUser("teacher", ["teacher"]);
    const staff = await makeUser("staff", ["staff"]);
    const customManager = await makeUser("manager", [custom.name]);
    const inactiveUser = await makeUser("inactiveuser", [inactive.name]);
    const ghostUser = await makeUser("missingrole", [name("missing")]);
    const target = await makeUser("target", ["student"]);

    let response = await call("/api/test/admin");
    assert.equal(response.status, 401, "unauthenticated request must be 401");
    response = await call("/api/test/admin", tokenFor(admin));
    assert.equal(response.status, 200, "Admin endpoint access");
    for (const [user, endpoint] of [[student, "/api/test/student"], [staff, "/api/test/staff"], [teacher, "/api/events"]]) {
      response = await call(endpoint, tokenFor(user));
      assert.equal(response.status, 200, `${user.roles[0]} authorized role endpoint`);
    }
    for (const user of [student, teacher, staff]) {
      response = await call("/api/test/admin", tokenFor(user));
      assert.equal(response.status, 403, `${user.roles[0]} must be denied Admin endpoint`);
    }
    response = await call("/api/permissions/roles", tokenFor(student));
    assert.equal(response.status, 403, "authenticated user without permission must be 403");
    for (const malformed of ["garbage", jwt.sign({ roles: ["admin"], tokenVersion: 0 }, secret, { expiresIn: -1, issuer: "fixloop-api", audience: "fixloop-client" })]) {
      response = await call("/api/test/admin", malformed);
      assert.equal(response.status, 401, "invalid/expired JWT must be 401");
    }
    response = await call("/api/permissions/roles", tokenFor(customManager));
    assert.equal(response.status, 200, "custom role receives explicit users:manage_roles");

    const customGrant = ALL_PERMISSIONS[0];
    custom.permissions = [customGrant];
    await custom.save();
    response = await call("/api/permissions/roles", tokenFor(customManager));
    assert.equal(response.status, 403, "permission update must take effect immediately");
    custom.permissions = ["users:manage_roles"];
    await custom.save();

    const escalation = await fetch(`${origin}/api/admin/users/${target._id}/roles`, { method: "PATCH", headers: { authorization: `Bearer ${tokenFor(customManager)}`, "content-type": "application/json" }, body: JSON.stringify({ roles: ["admin"] }) });
    assert.equal(escalation.status, 403, "non-Admin role manager must not grant Admin");
    assert.deepEqual((await User.findById(target._id).select("roles").lean()).roles, ["student"], "rejected escalation must leave target unchanged");

    response = await call("/api/permissions/roles", tokenFor(inactiveUser));
    assert.equal(response.status, 403, "inactive role cannot authorize");
    response = await call("/api/permissions/roles", tokenFor(ghostUser));
    assert.equal(response.status, 403, "missing role cannot authorize");

    const wildcardRole = new Role({ name: name("wildcard"), label: "Invalid Wildcard", isSystem: false, permissions: ["*"] });
    await assert.rejects(wildcardRole.validate(), /Invalid or duplicate permissions/);
    const wildcardResponse = await fetch(`${origin}/api/permissions/roles`, { method: "POST", headers: { authorization: `Bearer ${tokenFor(admin)}`, "content-type": "application/json" }, body: JSON.stringify({ name: name("attempt"), label: "Attempt", permissions: ["*"] }) });
    assert.equal(wildcardResponse.status, 400, "custom wildcard role must be rejected by API");

    // Revoke role-manager permission from the custom role and verify API denial.
    custom.permissions = ["dashboard:read"];
    await custom.save();
    response = await call("/api/permissions/roles", tokenFor(customManager));
    assert.equal(response.status, 403, "removed permission no longer authorizes");
    console.log("PASS real MongoDB/API integration checks (test-created records only)");
  } finally {
    if (createdUsers.length) await User.deleteMany({ _id: { $in: createdUsers } });
    if (createdRoles.length) await Role.deleteMany({ _id: { $in: createdRoles } });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
