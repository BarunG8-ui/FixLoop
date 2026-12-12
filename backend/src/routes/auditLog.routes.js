
const express = require("express");

const { authenticateUser } = require("../middleware/auth.middleware");
const {
  requirePermission,
} = require("../middleware/permission.middleware");

const {
  getAuditLogs,
} = require("../controllers/auditLog.controller");

const router = express.Router();

router.use(authenticateUser);

router.get(
  "/",
  requirePermission("audit_logs:read"),
  getAuditLogs
);

module.exports = router;
