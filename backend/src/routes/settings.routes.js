
const express = require("express");

const router = express.Router();

const {
  getSystemSettings,
  updateSystemSettings,
} = require("../controllers/settings.controller");

const { authenticateUser } = require("../middleware/auth.middleware");

const {
  requirePermission,
} = require("../middleware/permission.middleware");

// All settings routes require authentication.
router.use(authenticateUser);

// GET: View system settings.
router.get(
  "/",
  requirePermission("settings:read"),
  getSystemSettings
);

// PUT: Update system settings.
router.put(
  "/",
  requirePermission("settings:update"),
  updateSystemSettings
);

module.exports = router;
