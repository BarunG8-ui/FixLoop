const express = require("express");
const { authenticateUser } = require("../middleware/auth.middleware");
const { requirePermission } = require("../middleware/permission.middleware");
const controller = require("../controllers/academicCatalog.controller");

const router = express.Router();
router.use(authenticateUser);

router.get("/me", requirePermission("academics:self"), controller.getMyAcademicRecords);
router.get("/teaching/me", requirePermission("academics:teach"), controller.getMyTeachingSubjects);
router.get("/people/:role", requirePermission("academics:manage"), controller.listEligibleUsers);

router.get("/:resource", requirePermission("academics:read"), controller.listAcademicRecords);
router.get("/:resource/:id", requirePermission("academics:read"), controller.getAcademicRecord);
router.post("/:resource", requirePermission("academics:manage"), controller.createAcademicRecord);
router.patch("/:resource/:id", requirePermission("academics:manage"), controller.updateAcademicRecord);
router.delete("/:resource/:id", requirePermission("academics:manage"), controller.deactivateAcademicRecord);

module.exports = router;
