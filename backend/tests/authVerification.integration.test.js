
// Isolated MongoDB/API coverage.
// Opt in with AUTH_VERIFICATION_INTEGRATION=1 and MONGODB_TEST_URI.
// Never connects through MONGODB_URI.

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Module = require("node:module");

const { isolatedDatabaseName } = require("./helpers/testDatabase");

test(
  "student registration verifies email before login; invite activation stays separate",
  {
    skip: process.env.AUTH_VERIFICATION_INTEGRATION !== "1",
  },
  async () => {
    assert.ok(
      process.env.MONGODB_TEST_URI,
      "MONGODB_TEST_URI is required; MONGODB_URI is never used"
    );

    const tag = `auth_verify_${crypto.randomBytes(6).toString("hex")}`;
    const dbName = isolatedDatabaseName(
      process.env.MONGODB_TEST_URI,
      tag
    );

    process.env.JWT_SECRET = crypto.randomBytes(48).toString("hex");
    process.env.CLIENT_URL = "http://localhost:5173";

    const sent = [];
    const originalLoad = Module._load;

    // Mock the email service so no real email is sent.
    Module._load = function (request, parent, isMain) {
      if (
        request === "../services/email.service" &&
        /controllers\/auth\.controller\.js$/.test(
          parent?.filename || ""
        )
      ) {
        return {
          sendInstitutionalEmail: async (mail) => {
            sent.push(mail);
          },
        };
      }

      return originalLoad.call(this, request, parent, isMain);
    };

    let server;
    let connected = false;

    try {
      const User = require("../src/models/User");
      const app = require("../src/app");

      await mongoose.connect(process.env.MONGODB_TEST_URI, {
        dbName,
        serverSelectionTimeoutMS: 5000,
      });

      connected = true;

      server = app.listen(0, "127.0.0.1");

      const origin = await new Promise((resolve, reject) => {
        server.once("listening", () => {
          resolve(
            `http://127.0.0.1:${server.address().port}`
          );
        });

        server.once("error", reject);
      });

      const email = `${tag}@example.invalid`;

      const post = (path, body) =>
        fetch(`${origin}/api/auth/${path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        });

      // --------------------------------------------------
      // 1. Student registration
      // --------------------------------------------------

      let response = await post("register", {
        firstName: "Test",
        lastName: "Student",
        email,
        password: "A-secure-test-password-42",
        confirmPassword: "A-secure-test-password-42",
        institutionalId: `student-${tag}`,
        phone: "5550100",
        admissionYear: new Date().getFullYear(),
      });

      assert.equal(response.status, 201);

      const registered = await User.findOne({ email }).select(
        "+emailVerificationTokenHash"
      );

      assert.ok(registered);
      assert.equal(registered.emailVerified, false);
      assert.deepEqual(registered.roles, ["student"]);
      assert.equal(registered.institutionalId, `student-${tag}`);
      assert.equal(registered.admissionYear, new Date().getFullYear());

      assert.equal(
        registered.emailVerificationTokenHash.length,
        64
      );

      assert.ok(
        registered.emailVerificationExpiresAt.getTime() >
          Date.now()
      );

      assert.equal(
        JSON.stringify(await response.json()).includes(
          registered.emailVerificationTokenHash
        ),
        false
      );

      const token = new URL(
        sent.at(-1).actionUrl
      ).searchParams.get("token");

      assert.ok(token);

      assert.equal(
        crypto
          .createHash("sha256")
          .update(token)
          .digest("hex"),
        registered.emailVerificationTokenHash
      );

      // --------------------------------------------------
      // 2. Login must fail before email verification
      // --------------------------------------------------

      response = await post("login", {
        email,
        password: "A-secure-test-password-42",
        confirmPassword: "A-secure-test-password-42",
      });

      assert.equal(response.status, 403);

      // --------------------------------------------------
      // 3. Duplicate registration must be rejected
      // --------------------------------------------------

      response = await post("register", {
        firstName: "Test",
        lastName: "Student",
        email,
        password: "A-secure-test-password-42",
      });

      assert.equal(response.status, 409);

      response = await post("register", {
        firstName: "Duplicate", lastName: "Student", email: `duplicate-${tag}@example.invalid`,
        password: "A-secure-test-password-42", confirmPassword: "A-secure-test-password-42", institutionalId: `student-${tag}`,
      });
      assert.equal(response.status, 409, "duplicate student ID must be rejected");

      // --------------------------------------------------
      // 4. Invalid registration must be rejected
      // --------------------------------------------------

      response = await post("register", {
        firstName: "Test",
        lastName: "Student",
        email: `bad-${tag}@example.invalid`,
        password: "short",
        confirmPassword: "short",
      });

      assert.equal(response.status, 400);

      // --------------------------------------------------
      // 5. Verify email
      // --------------------------------------------------

      response = await post("verify-email", { token });

      assert.equal(response.status, 200);

      const verifiedUser = await User.findById(registered._id);

      assert.equal(verifiedUser.emailVerified, true);

      // --------------------------------------------------
      // 6. Verification token must be single-use
      // --------------------------------------------------

      response = await post("verify-email", { token });

      assert.equal(
        response.status,
        400,
        "verification token is single use"
      );

      // --------------------------------------------------
      // 7. Login succeeds after email verification
      // --------------------------------------------------

      response = await post("login", {
        email,
        password: "A-secure-test-password-42",
      });

      assert.equal(response.status, 200);
      const signedIn = await response.json();
      const sessionToken = signedIn.data.token;
      response = await fetch(`${origin}/api/auth/change-password`, {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${sessionToken}` },
        body: JSON.stringify({ currentPassword: "A-secure-test-password-42", newPassword: "Changed-test-password-54", confirmPassword: "Changed-test-password-54" }),
      });
      assert.equal(response.status, 200, "user can change their password");
      response = await fetch(`${origin}/api/auth/me`, { headers: { authorization: `Bearer ${sessionToken}` } });
      assert.equal(response.status, 401, "password change revokes the previous session");
      response = await post("login", { email, password: "A-secure-test-password-42" });
      assert.equal(response.status, 401, "old password is no longer valid");
      response = await post("login", { email, password: "Changed-test-password-54" });
      assert.equal(response.status, 200, "new password works");

      // --------------------------------------------------
      // 8. Expired verification token must be rejected
      // --------------------------------------------------

      const expiredToken = crypto
        .randomBytes(32)
        .toString("base64url");

      await User.create({
        firstName: "Expired",
        lastName: "Student",
        email: `expired-${tag}@example.invalid`,
        password: "A-secure-test-password-42",
        roles: ["student"],
        emailVerificationTokenHash: crypto
          .createHash("sha256")
          .update(expiredToken)
          .digest("hex"),
        emailVerificationExpiresAt: new Date(
          Date.now() - 1000
        ),
      });

      response = await post("verify-email", {
        token: expiredToken,
      });

      assert.equal(
        response.status,
        400,
        "expired verification token is rejected"
      );

      // --------------------------------------------------
      // 9. Invitation acceptance
      // --------------------------------------------------

      const inviteToken = crypto
        .randomBytes(32)
        .toString("base64url");

      const invited = await User.create({
        firstName: "Invited",
        lastName: "Staff",
        email: `invite-${tag}@example.invalid`,
        password: crypto.randomBytes(32).toString("hex"),
        roles: ["staff"],
        accountStatus: "pending",
        emailVerified: false,
        invitationTokenHash: crypto
          .createHash("sha256")
          .update(inviteToken)
          .digest("hex"),
        invitationExpiresAt: new Date(
          Date.now() + 60_000
        ),
      });

      response = await post("accept-invitation", {
        token: inviteToken,
        password: "Invitation-password-42",
        confirmPassword: "Invitation-password-42",
      });

      assert.equal(response.status, 200);

      const activated = await User.findById(invited._id);

      assert.equal(activated.accountStatus, "active");
      assert.equal(activated.emailVerified, true);
      assert.deepEqual(activated.roles, ["staff"]);

      // --------------------------------------------------
      // 10. Invitation token must be single-use
      // --------------------------------------------------

      response = await post("accept-invitation", {
        token: inviteToken,
        password: "Invitation-password-42",
        confirmPassword: "Invitation-password-42",
      });

      assert.equal(
        response.status,
        400,
        "invitation token is single use"
      );
    } finally {
      // Restore the module loader and environment.
      Module._load = originalLoad;

      // Close the test server.
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }

      // Clean up only the isolated test database.
      if (connected) {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
      }
    }
  }
);
