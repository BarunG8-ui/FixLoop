
const express = require("express");

const {
  getDashboardStats,
  getPrincipalDashboardStats,
} = require("../controllers/adminDashboard.controller");

const {
  authenticateUser,
} = require("../middleware/auth.middleware");

const {
  authorizeRoles,
} = require("../middleware/role.middleware");

const router = express.Router();

router.use(authenticateUser);

router.get("/stats", authorizeRoles("admin"), getDashboardStats);
router.get("/principal-stats", authorizeRoles("principal"), getPrincipalDashboardStats);

module.exports = router;
