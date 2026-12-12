
const express = require("express");
const router = express.Router();

const {
  getStaff,
  getStaffById,
  createStaff,
  updateStaff,
  updateStaffStatus,
} = require("../controllers/staff.controller");

const { authenticateUser } = require("../middleware/auth.middleware");
const { requirePermission } = require("../middleware/permission.middleware");
const { PERMISSIONS } = require("../config/permissions");

router.use(authenticateUser);

router.get("/", requirePermission(PERMISSIONS.STAFF_READ), getStaff);
router.get("/:staffId", requirePermission(PERMISSIONS.STAFF_READ), getStaffById);
router.post("/", requirePermission(PERMISSIONS.STAFF_CREATE), createStaff);
router.patch("/:staffId", requirePermission(PERMISSIONS.STAFF_UPDATE), updateStaff);
router.patch(
  "/:staffId/status",
  requirePermission(PERMISSIONS.STAFF_UPDATE),
  updateStaffStatus
);

module.exports = router;
