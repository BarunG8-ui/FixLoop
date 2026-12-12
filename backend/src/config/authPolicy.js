function parseEmailVerificationEnvironment(value = process.env.REQUIRE_EMAIL_VERIFICATION) {
  if (value === undefined || value.trim() === "") return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  throw new Error("REQUIRE_EMAIL_VERIFICATION must be true or false");
}

function isEmailVerificationRequired(databaseSetting, environmentValue) {
  const environmentSetting = parseEmailVerificationEnvironment(environmentValue);
  if (environmentSetting !== undefined) return environmentSetting;
  return databaseSetting !== false;
}

function validateAuthPolicyEnvironment() {
  parseEmailVerificationEnvironment();
}

module.exports = { isEmailVerificationRequired, validateAuthPolicyEnvironment };
