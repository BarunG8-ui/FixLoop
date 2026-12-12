const express = require("express");
const { authenticateUser } = require("../middleware/auth.middleware");
const { requirePermission } = require("../middleware/permission.middleware");
const controller = require("../controllers/attendance.controller");

const router = express.Router();
router.use(authenticateUser);
router.get("/me", requirePermission("attendance:read"), controller.myAttendance);
router.get("/overview", requirePermission("attendance:analytics"), controller.overview);
router.get("/subjects", requirePermission("attendance:read"), controller.subjects);
router.get("/roster", requirePermission("attendance:mark"), controller.roster);
router.get("/sessions", requirePermission("attendance:read"), controller.sessions);
router.post("/sessions", requirePermission("attendance:mark"), controller.createSession);
router.patch("/sessions/:id", requirePermission("attendance:mark"), controller.updateSession);

module.exports = router;
