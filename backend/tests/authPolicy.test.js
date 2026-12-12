const test = require("node:test");
const assert = require("node:assert/strict");
const { isEmailVerificationRequired } = require("../src/config/authPolicy");

test("REQUIRE_EMAIL_VERIFICATION=false overrides a database requirement", () => {
  assert.equal(isEmailVerificationRequired(true, "false"), false);
});

test("REQUIRE_EMAIL_VERIFICATION=true overrides an optional database setting", () => {
  assert.equal(isEmailVerificationRequired(false, "true"), true);
});

test("database policy is used when the environment setting is absent", () => {
  const previous = process.env.REQUIRE_EMAIL_VERIFICATION;
  delete process.env.REQUIRE_EMAIL_VERIFICATION;
  try {
    assert.equal(isEmailVerificationRequired(false), false);
    assert.equal(isEmailVerificationRequired(true), true);
    assert.equal(isEmailVerificationRequired(undefined), true);
  } finally {
    if (previous === undefined) delete process.env.REQUIRE_EMAIL_VERIFICATION;
    else process.env.REQUIRE_EMAIL_VERIFICATION = previous;
  }
});

test("invalid environment values fail validation instead of silently changing policy", () => {
  assert.throws(() => isEmailVerificationRequired(true, "sometimes"), /must be true or false/);
});
