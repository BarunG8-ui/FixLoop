
const express = require("express");
const { createRateLimiter } = require("../middleware/rateLimit");

const {
  registerUser,
  loginUser,
  getCurrentUser,
  updateProfile,
  logoutUser,
  acceptInvitation,
  verifyEmail,
  requestPasswordReset,
  resetPassword,
  requestEmailChange,
  confirmEmailChange,
  changePassword,
  resendVerificationEmail,
  getRegistrationOptions,
} = require("../controllers/auth.controller");

const {
  authenticateUser,
} = require("../middleware/auth.middleware");

const {
  requireCanonicalAdmin,
} = require("../middleware/permission.middleware");

const router = express.Router();

// ============================================
// RATE LIMITERS
// ============================================

const loginLimiter = createRateLimiter({ name: "auth-login", limitEnv: "AUTH_LOGIN_LIMIT", windowEnv: "AUTH_LOGIN_WINDOW_MS", defaultLimit: 20, skipSuccessfulRequests: true, message: "Too many unsuccessful sign-in attempts from this network. Wait before trying again." });
const registrationLimiter = createRateLimiter({ name: "auth-registration", limitEnv: "AUTH_REGISTER_LIMIT", windowEnv: "AUTH_REGISTER_WINDOW_MS", defaultLimit: 10, defaultWindowMs: 60 * 60 * 1000, message: "Too many registration attempts from this network. Try again later." });
const verificationLimiter = createRateLimiter({ name: "auth-verification", limitEnv: "AUTH_VERIFY_LIMIT", windowEnv: "AUTH_VERIFY_WINDOW_MS", defaultLimit: 10, message: "Too many verification attempts from this network. Wait before trying again." });
const invitationLimiter = createRateLimiter({ name: "auth-invitation", limitEnv: "AUTH_INVITATION_LIMIT", windowEnv: "AUTH_INVITATION_WINDOW_MS", defaultLimit: 10, message: "Too many invitation attempts from this network. Wait before trying again." });
const passwordResetRequestLimiter = createRateLimiter({ name: "auth-password-reset-request", limitEnv: "AUTH_RESET_REQUEST_LIMIT", windowEnv: "AUTH_RESET_REQUEST_WINDOW_MS", defaultLimit: 5, message: "Too many password reset requests from this network. Wait before trying again." });
const passwordResetLimiter = createRateLimiter({ name: "auth-password-reset", limitEnv: "AUTH_RESET_LIMIT", windowEnv: "AUTH_RESET_WINDOW_MS", defaultLimit: 10, message: "Too many password reset attempts from this network. Wait before trying again." });
const passwordChangeLimiter = createRateLimiter({ name: "auth-password-change", limitEnv: "AUTH_CHANGE_PASSWORD_LIMIT", windowEnv: "AUTH_CHANGE_PASSWORD_WINDOW_MS", defaultLimit: 8, message: "Too many password change attempts from this network. Wait before trying again." });
const emailChangeLimiter = createRateLimiter({ name: "auth-email-change", limitEnv: "AUTH_EMAIL_CHANGE_LIMIT", windowEnv: "AUTH_EMAIL_CHANGE_WINDOW_MS", defaultLimit: 5, message: "Too many email change attempts from this network. Wait before trying again." });

// ============================================
// PUBLIC AUTHENTICATION ROUTES
// ============================================

router.post("/register", registrationLimiter, registerUser);
router.post("/resend-verification", verificationLimiter, resendVerificationEmail);
router.get("/registration-options", getRegistrationOptions);

router.post("/login", loginLimiter, loginUser);

router.post(
  "/accept-invitation",
  invitationLimiter,
  acceptInvitation
);

router.post(
  "/verify-email",
  verificationLimiter,
  verifyEmail
);

router.post(
  "/password-reset/request",
  passwordResetRequestLimiter,
  requestPasswordReset
);

router.post(
  "/password-reset",
  passwordResetLimiter,
  resetPassword
);

// ============================================
// SUPER ADMIN EMAIL CHANGE
// ============================================

// Request email change.
// Requires authentication and canonical Admin role.

router.post(
  "/email-change/request",
  emailChangeLimiter,
  authenticateUser,
  requireCanonicalAdmin,
  requestEmailChange
);

// Confirm email change.
// Public because the recipient verifies using a
// single-use email verification link.

router.post(
  "/email-change/confirm",
  verificationLimiter,
  confirmEmailChange
);

// ============================================
// AUTHENTICATED USER ROUTES
// ============================================

router.get(
  "/me",
  authenticateUser,
  getCurrentUser
);

router.patch(
  "/me",
  authenticateUser,
  updateProfile
);

router.post("/change-password", passwordChangeLimiter, authenticateUser, changePassword);

// ============================================
// LOGOUT
// ============================================

router.post(
  "/logout",
  authenticateUser,
  logoutUser
);

module.exports = router;
