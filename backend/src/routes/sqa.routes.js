
const express = require("express");

const {
  authenticateUser
} = require("../middleware/auth.middleware");

const {
  requirePermission
} = require("../middleware/permission.middleware");

const {
  listSqaAssignees,
  listAudits,
  createAudit,
  updateAudit,
  addFinding,
  updateFinding,
  getQualityReport
} = require("../controllers/sqa.controller");

const router = express.Router();

// All SQA endpoints require authentication.
router.use(authenticateUser);

// Eligible teachers and staff for finding assignment.
router.get(
  "/assignees",
  requirePermission("sqa:audit"),
  listSqaAssignees
);

// View audits.
router.get(
  "/audits",
  requirePermission("sqa:read"),
  listAudits
);

// Create audit.
router.post(
  "/audits",
  requirePermission("sqa:audit"),
  createAudit
);

// Update audit.
router.patch(
  "/audits/:auditId",
  requirePermission("sqa:audit"),
  updateAudit
);

// Add finding.
router.post(
  "/audits/:auditId/findings",
  requirePermission("sqa:audit"),
  addFinding
);

// Update finding.
router.patch(
  "/audits/:auditId/findings/:findingId",
  requirePermission("sqa:read"),
  updateFinding
);

// Generate quality report.
router.get(
  "/reports",
  requirePermission("sqa:reports"),
  getQualityReport
);

module.exports = router;
