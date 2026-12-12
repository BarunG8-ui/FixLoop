
const express = require("express");

const {
  authenticateUser,
} = require("../middleware/auth.middleware");

const {
  authorizeRoles,
} = require("../middleware/role.middleware");

const router = express.Router();

// Student-only route
router.get(
  "/student",
  authenticateUser,
  authorizeRoles("student"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Student access granted",
      role: req.user.roles,
    });
  }
);

// Staff-only route
router.get(
  "/staff",
  authenticateUser,
  authorizeRoles("staff"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Staff access granted",
      role: req.user.roles,
    });
  }
);

// Admin-only route
router.get(
  "/admin",
  authenticateUser,
  authorizeRoles("admin"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Admin access granted",
      role: req.user.roles,
    });
  }
);

module.exports = router;
