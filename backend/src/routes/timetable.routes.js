const express = require("express");
const { authenticateUser } = require("../middleware/auth.middleware");
const { requirePermission } = require("../middleware/permission.middleware");
const controller = require("../controllers/timetable.controller");

const router = express.Router();
router.use(authenticateUser);
router.get("/", requirePermission("timetable:read"), controller.list);
router.post("/", requirePermission("timetable:manage"), controller.create);
router.patch("/:id", requirePermission("timetable:manage"), controller.update);
router.delete("/:id", requirePermission("timetable:manage"), controller.deactivate);
module.exports = router;
