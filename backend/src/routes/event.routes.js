
const express = require("express");
const router = express.Router();

const {
  getEvents,
  getEventById,
  getEligibleCoordinators,
  createEvent,
  updateEvent,
  submitEventForApproval,
  rejectEvent,
  approveEvent,
  updateEventStatus,
  deleteEvent,
} = require("../controllers/event.controller");

const { authenticateUser } = require("../middleware/auth.middleware");
const { requirePermission } = require("../middleware/permission.middleware");

router.use(authenticateUser);

// List events
router.get(
  "/",
  requirePermission("events:read"),
  getEvents
);

// Coordinators — before /:id
router.get(
  "/coordinators",
  requirePermission("events:create"),
  getEligibleCoordinators
);

// Get one event
router.get(
  "/:id",
  requirePermission("events:read"),
  getEventById
);

// Create event
router.post(
  "/",
  requirePermission("events:create"),
  createEvent
);

// Edit event
router.put(
  "/:id",
  requirePermission("events:update"),
  updateEvent
);

// Submit draft for approval
router.patch(
  "/:id/submit",
  requirePermission("events:create"),
  submitEventForApproval
);

// Approve and publish
router.patch(
  "/:id/approve",
  requirePermission("events:approve"),
  approveEvent
);

router.patch(
  "/:id/reject",
  requirePermission("events:approve"),
  rejectEvent
);

// Update lifecycle status
router.patch(
  "/:id/status",
  requirePermission("events:update"),
  updateEventStatus
);

// Delete event
router.delete(
  "/:id",
  requirePermission("events:delete"),
  deleteEvent
);

module.exports = router;
