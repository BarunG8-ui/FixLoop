// Real MongoDB/API checks. Opt in with EMAIL_CHANGE_INTEGRATION=1 and MONGODB_URI.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const Module = require("node:module");

test("Super Admin email change verifies new address and invalidates old sessions", { skip: process.env.EMAIL_CHANGE_INTEGRATION !== "1" }, async () => {
  require("dotenv").config();
  assert.ok(process.env.MONGODB_URI, "MONGODB_URI must be set");
  const secret = crypto.randomBytes(48).toString("hex");
  process.env.JWT_SECRET = secret;
  process.env.CLIENT_URL = "http://localhost:5173";
  const sent = [];
  const oldLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === "../services/email.service" && /controllers\/auth\.controller\.js$/.test(parent?.filename || "")) return { sendInstitutionalEmail: async (mail) => { sent.push(mail); } };
    return oldLoad.call(this, request, parent, isMain);
  };
  const Role = require("../src/models/Role");
  const User = require("../src/models/User");
  const AuditLog = require("../src/models/AuditLog");
  const app = require("../src/app");
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const server = app.listen(0, "127.0.0.1");
  const origin = await new Promise((resolve) => server.once("listening", () => resolve(`http://127.0.0.1:${server.address().port}`)));
  const suffix = crypto.randomBytes(8).toString("hex");
  const oldEmail = `email-change-${suffix}@example.invalid`;
  const newEmail = `email-change-new-${suffix}@example.invalid`;
  let user;
  let colliding;
  try {
    assert.ok(await Role.findCanonicalAdmin(), "canonical Admin role must be seeded");
    user = await User.create({ firstName: "Email", lastName: "Change Admin", email: oldEmail, password: "Email-change-test-password-42!", roles: ["admin"], accountStatus: "active", emailVerified: true });
    colliding = await User.create({ firstName: "Other", lastName: "Account", email: newEmail, password: "Email-change-other-password-42!", roles: ["student"], accountStatus: "active" });
    const id = String(user._id);
    const originalHash = (await User.findById(user._id).select("+password")).password;
    const originalVersion = user.tokenVersion;
    const tokenFor = () => jwt.sign({ roles: user.roles, tokenVersion: originalVersion }, secret, { subject: id, expiresIn: "10m", issuer: "fixloop-api", audience: "fixloop-client" });
    const post = (path, body, bearer = tokenFor()) => fetch(`${origin}${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` }, body: JSON.stringify(body) });
    let response = await post("/api/auth/email-change/request", { email: newEmail });
    assert.equal(response.status, 409, "existing email must be rejected");
    await User.deleteOne({ _id: colliding._id });
    response = await post("/api/auth/email-change/request", { email: newEmail });
    assert.equal(response.status, 202);
    const pending = await User.findById(user._id).select("+emailChangeTokenHash +emailChangeTarget");
    assert.equal(pending.email, oldEmail, "email remains unchanged until verification");
    assert.equal(pending.emailChangeTarget, newEmail);
    assert.ok(pending.emailChangeTokenHash);
    assert.equal(JSON.stringify(await response.json()).includes(pending.emailChangeTokenHash), false);
    const rawToken = new URL(sent.at(-1).actionUrl).searchParams.get("token");
    assert.ok(rawToken);
    assert.notEqual(crypto.createHash("sha256").update(rawToken).digest("hex"), rawToken, "only token digest is stored");
    response = await post("/api/auth/email-change/confirm", { token: "x".repeat(40) });
    assert.equal(response.status, 400, "invalid token is rejected");
    response = await post("/api/auth/email-change/confirm", { token: rawToken });
    assert.equal(response.status, 200);
    const updated = await User.findById(user._id).select("+password +emailChangeTokenHash +emailChangeTarget");
    assert.equal(String(updated._id), id, "user ID is preserved");
    assert.equal(updated.email, newEmail);
    assert.equal(updated.password, originalHash, "password hash is preserved");
    assert.deepEqual(updated.roles, ["admin"], "canonical Admin role is preserved");
    assert.equal(updated.tokenVersion, originalVersion + 1);
    assert.equal(updated.emailChangeTokenHash, undefined, "token is consumed");
    assert.equal(updated.emailChangeTarget, undefined);
    // A consumed verification token cannot be reused.
    response = await post("/api/auth/email-change/confirm", {
      token: rawToken,
    });
    assert.equal(response.status, 400, "verification token cannot be reused");

    // The old JWT session must now be invalid.
    response = await fetch(`${origin}/api/auth/me`, {
      method: "GET",
      headers: {
        authorization: `Bearer ${tokenFor()}`,
      },
    });

    assert.equal(
      response.status,
      401,
      "old session is invalidated after completion"
    );
    assert.ok(await AuditLog.exists({ "actor.userId": user._id, action: "EMAIL_CHANGED", resourceId: id }));
    const logs = await AuditLog.find({ "actor.userId": user._id, action: "EMAIL_CHANGED" }).lean();
    assert.equal(JSON.stringify(logs).includes(rawToken), false, "audit log does not contain verification token");
  } finally {
    Module._load = oldLoad;
    if (user) await User.deleteOne({ _id: user._id });
    if (colliding) await User.deleteOne({ _id: colliding._id });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
