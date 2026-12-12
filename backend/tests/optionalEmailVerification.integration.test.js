// Isolated API coverage for optional email verification.
// Opt in with OPTIONAL_EMAIL_VERIFICATION_INTEGRATION=1 and MONGODB_TEST_URI.
// Never connects through MONGODB_URI.

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Module = require("node:module");
const { isolatedDatabaseName } = require("./helpers/testDatabase");

test("optional verification permits eligible active accounts and keeps approval gates", {
  skip: process.env.OPTIONAL_EMAIL_VERIFICATION_INTEGRATION !== "1",
}, async () => {
  assert.ok(process.env.MONGODB_TEST_URI, "MONGODB_TEST_URI is required; MONGODB_URI is never used");
  const tag = `auth_optional_${crypto.randomBytes(6).toString("hex")}`;
  const dbName = isolatedDatabaseName(process.env.MONGODB_TEST_URI, tag);
  const savedEnv = Object.fromEntries(["JWT_SECRET", "CLIENT_URL", "REQUIRE_EMAIL_VERIFICATION"].map((key) => [key, process.env[key]]));
  process.env.JWT_SECRET = crypto.randomBytes(48).toString("hex");
  process.env.CLIENT_URL = "http://localhost:5173";
  process.env.REQUIRE_EMAIL_VERIFICATION = "false";
  const sent = [];
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === "../services/email.service" && /controllers\/auth\.controller\.js$/.test(parent?.filename || "")) {
      return { sendInstitutionalEmail: async (mail) => sent.push(mail) };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  let server;
  let connected = false;
  try {
    const User = require("../src/models/User");
    const SystemSetting = require("../src/models/SystemSetting");
    const app = require("../src/app");
    await mongoose.connect(process.env.MONGODB_TEST_URI, { dbName, serverSelectionTimeoutMS: 5000 });
    connected = true;
    await SystemSetting.create({ key: "main", registration: { requireEmailVerification: true, requireStudentApproval: false } });
    server = app.listen(0, "127.0.0.1");
    const origin = await new Promise((resolve, reject) => {
      server.once("listening", () => resolve(`http://127.0.0.1:${server.address().port}`));
      server.once("error", reject);
    });
    const post = (path, body) => fetch(`${origin}/api/auth/${path}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
    const password = "A-secure-test-password-42";

    // This proves env=false overrides the persisted default of true.
    let response = await post("register", {
      firstName: "Test", lastName: "Student", email: `${tag}@example.invalid`, password,
      confirmPassword: password, institutionalId: `student-${tag}`,
    });
    assert.equal(response.status, 201);
    const created = await User.findOne({ email: `${tag}@example.invalid` }).select("+emailVerificationTokenHash");
    assert.ok(created);
    assert.equal(created.emailVerified, true);
    assert.equal(created.emailVerificationTokenHash, undefined);
    assert.deepEqual(created.roles, ["student"], "public registration must not grant elevated roles");
    assert.equal(sent.length, 0, "optional verification must not send a blocking verification email");
    response = await post("login", { email: created.email, password });
    assert.equal(response.status, 200, "student can log in immediately after registration");
    assert.ok((await response.json()).data.token);

    // Eligible existing institutional roles may sign in while unverified.
    // In FixLoop, the canonical `admin` role is displayed as Super Admin.
    for (const { role, label } of [
      { role: "teacher", label: "Teacher" },
      { role: "staff", label: "Staff" },
      { role: "admin", label: "Admin" },
      { role: "admin", label: "Super Admin" },
    ]) {
      const user = await User.create({ firstName: label, lastName: "User", email: `${label.toLowerCase().replace(" ", "-")}-${tag}@example.invalid`, password, roles: [role], accountStatus: "active", emailVerified: false });
      response = await post("login", { email: user.email, password });
      assert.equal(response.status, 200, `${label} login should not require email verification`);
    }

    const pending = await User.create({ firstName: "Pending", lastName: "Student", email: `pending-${tag}@example.invalid`, password, roles: ["student"], accountStatus: "pending", emailVerified: true });
    response = await post("login", { email: pending.email, password });
    assert.equal(response.status, 403, "pending approval remains enforced");
    const suspended = await User.create({ firstName: "Suspended", lastName: "Staff", email: `suspended-${tag}@example.invalid`, password, roles: ["staff"], accountStatus: "suspended", emailVerified: false });
    response = await post("login", { email: suspended.email, password });
    assert.equal(response.status, 403, "suspension remains enforced");

    await SystemSetting.updateOne({ key: "main" }, { $set: { "registration.requireStudentApproval": true } });
    response = await post("register", {
      firstName: "Approval", lastName: "Student", email: `approval-${tag}@example.invalid`, password,
      confirmPassword: password, institutionalId: `approval-${tag}`,
    });
    assert.equal(response.status, 201);
    const awaitingApproval = await User.findOne({ email: `approval-${tag}@example.invalid` });
    assert.equal(awaitingApproval.accountStatus, "pending");
    response = await post("login", { email: awaitingApproval.email, password });
    assert.equal(response.status, 403, "new student still waits for institutional approval when configured");
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (connected) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
    Module._load = originalLoad;
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
