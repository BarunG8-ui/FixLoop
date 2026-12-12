
const express = require("express");

const {
  getAllUsers,
  getUserById,
  getUserActivity,
  updateUserRoles,
  updateUserStatus,
  updateUserDetails,
} = require("../controllers/adminUser.controller");

const { authenticateUser } = require("../middleware/auth.middleware");
const { requirePermission } = require("../middleware/permission.middleware");
const { requireCanonicalAdmin } = require("../middleware/permission.middleware");
const { createInvitation, resendInvitation, sendPasswordReset, resendStudentVerification } = require("../controllers/adminUser.controller");
const { createRateLimiter } = require("../middleware/rateLimit");

const router = express.Router();

// All routes require authentication
router.use(authenticateUser);
router.use(requireCanonicalAdmin);
const accountActionLimiter = createRateLimiter({ name: "admin-account-actions", limitEnv: "ADMIN_ACCOUNT_ACTION_LIMIT", windowEnv: "ADMIN_ACCOUNT_ACTION_WINDOW_MS", defaultLimit: 20, defaultWindowMs: 60 * 60 * 1000, message: "Too many account management requests. Wait before trying again." });

router.post("/users/invitations", accountActionLimiter, requirePermission("users:create"), createInvitation);
router.post("/users/:userId/resend-invitation", accountActionLimiter, requirePermission("users:update"), resendInvitation);
router.post("/users/:userId/password-reset", accountActionLimiter, requirePermission("users:update"), sendPasswordReset);
router.post("/users/:userId/resend-verification", accountActionLimiter, requirePermission("users:update"), resendStudentVerification);

// Read users
router.get("/users", requirePermission("users:read"), getAllUsers);

router.get(
  "/users/:userId/activity",
  requirePermission("users:read"),
  getUserActivity
);

router.get(
  "/users/:userId",
  requirePermission("users:read"),
  getUserById
);

// Manage user roles
router.patch(
  "/users/:userId",
  requirePermission("users:update"),
  updateUserDetails
);

router.patch(
  "/users/:userId/roles",
  requirePermission("users:manage_roles"),
  updateUserRoles
);

// Update account status
router.patch(
  "/users/:userId/status",
  requirePermission("users:update"),
  updateUserStatus
);

module.exports = router;
