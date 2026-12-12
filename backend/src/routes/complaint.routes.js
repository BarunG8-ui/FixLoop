
const express = require("express");

const {
  authenticateUser,
} = require("../middleware/auth.middleware");

const {
  requirePermission,
} = require("../middleware/permission.middleware");

const {
  createComplaint,
  getComplaints,
  getComplaintById,
  assignComplaint,
  updateComplaintStatus,
  resolveComplaint,
  rejectComplaint,
  addInternalRemark,
  reopenComplaint,
  sendComplaintReminder,
  requestComplaintClarification,
  closeComplaint,
  getEligibleAssignees,
  getComplaintCategories,
  createComplaintCategory,
  updateComplaintCategory,
  getComplaintConfiguration,
  updateComplaintConfiguration,
  getComplaintAnalytics,
} = require("../controllers/complaint.controller");

const router = express.Router();

// All complaint endpoints require authentication.
router.use(authenticateUser);

// ============================================
// GET /api/complaints
// Retrieve complaints
// ============================================

router.get(
  "/",
  requirePermission("complaints:read"),
  getComplaints
);
router.get("/assignees", requirePermission("complaints:assign"), getEligibleAssignees);
router.get("/categories", requirePermission("complaints:read"), getComplaintCategories);
router.post("/categories", requirePermission("complaints:configure"), createComplaintCategory);
router.patch("/categories/:slug", requirePermission("complaints:configure"), updateComplaintCategory);
router.get("/configuration", requirePermission("complaints:configure"), getComplaintConfiguration);
router.put("/configuration", requirePermission("complaints:configure"), updateComplaintConfiguration);
router.get("/analytics", requirePermission("complaints:analytics"), getComplaintAnalytics);

// ============================================
// POST /api/complaints
// Submit a complaint
// ============================================

router.post(
  "/",
  requirePermission("complaints:create"),
  createComplaint
);

// ============================================
// GET /api/complaints/:id
// Retrieve one complaint
// ============================================

router.get(
  "/:id",
  requirePermission("complaints:read"),
  getComplaintById
);

// ============================================
// PATCH /api/complaints/:id/assign
// Assign complaint
// ============================================

router.patch(
  "/:id/assign",
  requirePermission("complaints:assign"),
  assignComplaint
);

// ============================================
// PATCH /api/complaints/:id/status
// Update complaint status
// ============================================

router.patch(
  "/:id/status",
  requirePermission("complaints:resolve"),
  updateComplaintStatus
);

// ============================================
// PATCH /api/complaints/:id/resolve
// Resolve complaint
// ============================================

router.patch(
  "/:id/resolve",
  requirePermission("complaints:resolve"),
  resolveComplaint
);

// ============================================
// PATCH /api/complaints/:id/reject
// Reject complaint
// ============================================

router.patch(
  "/:id/reject",
  requirePermission("complaints:resolve"),
  rejectComplaint
);

router.post("/:id/remarks", requirePermission("complaints:resolve"), addInternalRemark);
router.patch("/:id/reopen", requirePermission("complaints:resolve"), reopenComplaint);
router.post("/:id/reminders", requirePermission("complaints:read"), sendComplaintReminder);
router.post("/:id/clarification", requirePermission("complaints:resolve"), requestComplaintClarification);
router.patch("/:id/close", requirePermission("complaints:resolve"), closeComplaint);

module.exports = router;
