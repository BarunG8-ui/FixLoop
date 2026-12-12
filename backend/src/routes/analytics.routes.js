
const express = require("express");

const {
  getAnalytics,
} = require("../controllers/analytics.controller");

const {
  authenticateUser,
} = require("../middleware/auth.middleware");

const {
  requirePermission,
} = require("../middleware/permission.middleware");

const router = express.Router();

router.use(authenticateUser);

router.get(
  "/",
  requirePermission("analytics:read"),
  getAnalytics
);

module.exports = router;
