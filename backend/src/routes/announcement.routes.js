const express = require("express");
const router = express.Router();
const { authenticateUser } = require("../middleware/auth.middleware");
const { requirePermission } = require("../middleware/permission.middleware");
const controller = require("../controllers/announcement.controller");

router.use(authenticateUser);
router.get("/active", requirePermission("announcements:read"), controller.getActiveAnnouncements);
router.get("/", requirePermission("announcements:read"), controller.getAnnouncements);
router.post("/", requirePermission("announcements:create"), controller.createAnnouncement);
router.patch("/:id/publish", requirePermission("announcements:publish"), controller.publishAnnouncement);
router.put("/:id", requirePermission("announcements:update"), controller.updateAnnouncement);
router.delete("/:id", controller.deleteAnnouncement);

module.exports = router;
