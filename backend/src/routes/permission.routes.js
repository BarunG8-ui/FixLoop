
const express = require("express");

const {
  authenticateUser,
} = require("../middleware/auth.middleware");

const {
  requirePermission,
} = require("../middleware/permission.middleware");

const {
  getMyPermissions,
  createRole,
  updateRole,
  getRolePermissions,
  getAvailablePermissions,
  updateRolePermissions,
  updateRoleStatus,
} = require("../controllers/permission.controller");

const router = express.Router();

// All permission endpoints require authentication.
router.use(authenticateUser);

// Current user's effective permissions.
router.get("/me", getMyPermissions);

router.post(
  "/roles",
  requirePermission("users:manage_roles"),
  createRole
);

// All database-backed roles.
router.get(
  "/roles",
  requirePermission("users:manage_roles"),
  getRolePermissions
);

// Available permission catalogue.
router.get(
  "/available",
  requirePermission("users:manage_roles"),
  getAvailablePermissions
);

// Update a role's permissions.
router.patch(
  "/roles/:roleId",
  requirePermission("users:manage_roles"),
  updateRolePermissions
);

router.patch(
  "/roles/:roleId/details",
  requirePermission("users:manage_roles"),
  updateRole
);

// Activate or deactivate a role.
router.patch(
  "/roles/:roleId/status",
  requirePermission("users:manage_roles"),
  updateRoleStatus
);

module.exports = router;
