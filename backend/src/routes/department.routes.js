
const express = require("express");
const router = express.Router();

const {
  authenticateUser,
} = require("../middleware/auth.middleware");

const {
  requirePermission,
} = require("../middleware/permission.middleware");

const {
  createDepartment,
  getDepartments,
  getDepartmentById,
  getEligibleDepartmentHeads,
  getDepartmentStaff,
  updateDepartment,
  deleteDepartment,
} = require("../controllers/department.controller");

router.use(authenticateUser);

// Department list
router.get(
  "/",
  requirePermission("departments:read"),
  getDepartments
);

// Eligible department heads — must be before /:id
router.get(
  "/eligible-heads",
  requirePermission("departments:update"),
  getEligibleDepartmentHeads
);

router.get(
  "/:id/staff",
  requirePermission("staff:read"),
  getDepartmentStaff
);

// Single department
router.get(
  "/:id",
  requirePermission("departments:read"),
  getDepartmentById
);

// Create
router.post(
  "/",
  requirePermission("departments:create"),
  createDepartment
);

// Update
router.put(
  "/:id",
  requirePermission("departments:update"),
  updateDepartment
);

// Delete
router.delete(
  "/:id",
  requirePermission("departments:delete"),
  deleteDepartment
);

module.exports = router;
