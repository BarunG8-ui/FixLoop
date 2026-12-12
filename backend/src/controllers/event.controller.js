const mongoose = require("mongoose");
const Event = require("../models/Event");
const User = require("../models/User");
const Department = require("../models/Department");
const Role = require("../models/Role");
const { emitEventNotification } = require("../services/eventNotification.service");

const CATEGORIES = [
  "academic",
  "cultural",
  "technical",
  "sports",
  "workshop",
  "seminar",
  "fest",
  "other",
];

const STATUSES = [
  "draft",
  "pending_approval",
  "rejected",
  "published",
  "ongoing",
  "completed",
  "cancelled",
];

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const populateEvent = (query) =>
  query
    .populate("coordinator", "firstName lastName email")
    .populate("department", "name code")
    .populate("createdBy", "firstName lastName email")
    .populate("approvedBy", "firstName lastName email");

async function validateReferences(data) {
  const result = {};

  if (data.coordinator !== undefined) {
    if (!data.coordinator) {
      result.coordinator = null;
    } else {
      if (!isValidId(data.coordinator)) {
        throw Object.assign(new Error("Invalid coordinator ID"), {
          status: 400,
        });
      }

      const coordinator = await User.findOne({
        _id: data.coordinator,
        roles: { $in: ["event_coordinator", "teacher", "staff", "principal"] },
        accountStatus: "active",
      }).select("_id");

      if (!coordinator) {
        throw Object.assign(
          new Error("Coordinator must be an active eligible user"),
          { status: 400 }
        );
      }

      result.coordinator = coordinator._id;
    }
  }

  if (data.department !== undefined) {
    if (!data.department) {
      result.department = null;
    } else {
      if (!isValidId(data.department)) {
        throw Object.assign(new Error("Invalid department ID"), {
          status: 400,
        });
      }

      const department = await Department.findById(data.department).select("_id");

      if (!department) {
        throw Object.assign(new Error("Department not found"), {
          status: 404,
        });
      }

      result.department = department._id;
    }
  }

  return result;
}

function validateEventDates(data) {
  const start = new Date(data.startDate);
  const end = new Date(data.endDate);

  if (
    !data.startDate ||
    !data.endDate ||
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime())
  ) {
    throw Object.assign(new Error("Valid start and end dates are required"), {
      status: 400,
    });
  }

  if (end < start) {
    throw Object.assign(
      new Error("Event end date cannot be before start date"),
      { status: 400 }
    );
  }

  if (start.toDateString() === end.toDateString()) {
    if (
      data.startTime &&
      data.endTime &&
      data.endTime <= data.startTime
    ) {
      throw Object.assign(
        new Error("End time must be later than start time"),
        { status: 400 }
      );
    }
  }

  if (data.registrationDeadline) {
    const deadline = new Date(data.registrationDeadline);

    if (Number.isNaN(deadline.getTime()) || deadline > start) {
      throw Object.assign(
        new Error("Registration deadline must be valid and no later than the event start"),
        { status: 400 }
      );
    }
  }
}

function validateEventFields(data, creating = false) {
  const required = [
    "title",
    "description",
    "category",
    "venue",
    "startDate",
    "endDate",
    "startTime",
    "endTime",
  ];

  if (creating) {
    for (const field of required) {
      if (
        data[field] === undefined ||
        data[field] === null ||
        String(data[field]).trim() === ""
      ) {
        throw Object.assign(new Error(`${field} is required`), {
          status: 400,
        });
      }
    }
  }

  if (data.category && !CATEGORIES.includes(data.category)) {
    throw Object.assign(new Error("Invalid event category"), {
      status: 400,
    });
  }

  if (data.capacity !== undefined && data.capacity !== null && data.capacity !== "") {
    const capacity = Number(data.capacity);

    if (!Number.isInteger(capacity) || capacity < 1) {
      throw Object.assign(new Error("Capacity must be a positive whole number"), {
        status: 400,
      });
    }
  }

  if (data.registrationRequired === true && !data.registrationDeadline) {
    // Deadline is optional in general; registration can remain open until event start.
  }

  if (data.startDate && data.endDate) {
    validateEventDates(data);
  }
}

function sendError(res, error) {
  return res.status(error.status || 500).json({
    success: false,
    message: error.message || "Internal server error",
  });
}

// Corrected permission helpers: select both name and permissions.
async function userHasEventUpdatePermission(user) {
  const roles = user?.roles || [];

  if (roles.includes("admin") && await Role.findCanonicalAdmin()) {
    return true;
  }

  const activeRoles = await Role.find({
    name: { $in: roles },
    isActive: true,
  }).select("name permissions");

  return activeRoles.some(
    (role) =>
      role.name !== "event_coordinator" &&
      (role.permissions || []).includes("events:update")
  );
}

async function userCanManageAllEvents(user) {
  const roles = user?.roles || [];

  if (roles.includes("admin") && await Role.findCanonicalAdmin()) {
    return true;
  }

  const activeRoles = await Role.find({
    name: { $in: roles },
    isActive: true,
  }).select("name permissions");

  return activeRoles.some(
    (role) =>
      role.name !== "event_coordinator" &&
      (role.permissions || []).some((permission) =>
        ["events:update", "events:approve", "events:delete"].includes(permission)
      )
  );
}

async function canEditEvent(user, event) {
  if (String(event.createdBy) === String(user?._id)) {
    return true;
  }

  if (user?.roles?.includes("admin") && await Role.findCanonicalAdmin()) {
    return true;
  }

  const activeRoles = await Role.find({
    name: { $in: user?.roles || [] },
    isActive: true,
  }).select("name permissions");

  return activeRoles.some(
    (role) =>
      role.name !== "event_coordinator" &&
      (role.permissions || []).includes("events:update")
  );
}

// GET /api/events
exports.getEvents = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
    const search = (req.query.search || "").trim();
    const { category, status, department } = req.query;

    const filter = {};

    if (!(await userCanManageAllEvents(req.user))) {
      filter.$and = [
        {
          $or: [
            { status: { $in: ["published", "ongoing"] } },
            { createdBy: req.user._id },
          ],
        },
      ];
    }

    if (category) {
      if (!CATEGORIES.includes(category)) {
        return res.status(400).json({
          success: false,
          message: "Invalid category filter",
        });
      }

      filter.category = category;
    }

    if (status) {
      if (!STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid status filter",
        });
      }

      filter.status = status;
    }

    if (department) {
      if (!isValidId(department)) {
        return res.status(400).json({
          success: false,
          message: "Invalid department filter",
        });
      }

      filter.department = department;
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");

      const searchFilter = {
        $or: [
          { title: regex },
          { description: regex },
          { venue: regex },
        ],
      };

      filter.$and = [...(filter.$and || []), searchFilter];
    }

    const statsScope = { ...filter };
    delete statsScope.status;

    const [events, total, all, published, pending, completed] =
      await Promise.all([
        populateEvent(
          Event.find(filter)
            .sort({ startDate: -1, createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
        ).lean(),

        Event.countDocuments(filter),
        Event.countDocuments(statsScope),
        Event.countDocuments({ ...statsScope, status: "published" }),
        Event.countDocuments({ ...statsScope, status: "pending_approval" }),
        Event.countDocuments({ ...statsScope, status: "completed" }),
      ]);

    res.status(200).json({
      success: true,
      message: "Events retrieved successfully",
      data: {
        events,
        statistics: {
          total: all,
          published,
          pendingApproval: pending,
          completed,
        },
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    sendError(res, error);
  }
};
// GET /api/events/coordinators
exports.getEligibleCoordinators = async (req, res) => {
  try {
    const coordinators = await User.find({
      roles: {
        $in: ["event_coordinator", "teacher", "staff", "principal"],
      },
      accountStatus: "active",
    })
      .select("firstName lastName email roles department")
      .populate("department", "name code")
      .sort({ firstName: 1 });

    res.status(200).json({
      success: true,
      data: { coordinators },
    });
  } catch (error) {
    sendError(res, error);
  }
};

// GET /api/events/:id
exports.getEventById = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID",
      });
    }

    const event = await populateEvent(
      Event.findById(req.params.id)
    );

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    const creatorId = event.createdBy?._id || event.createdBy;

    if (
      !["published", "ongoing"].includes(event.status) &&
      String(creatorId) !== String(req.user._id) &&
      !(await userCanManageAllEvents(req.user))
    ) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    res.status(200).json({
      success: true,
      data: { event },
    });
  } catch (error) {
    sendError(res, error);
  }
};

// POST /api/events
exports.createEvent = async (req, res) => {
  try {
    const data = req.body;

    validateEventFields(data, true);

    if (data.status && data.status !== "draft") {
      return res.status(400).json({
        success: false,
        message: "New events must be created as drafts and submitted through the approval workflow",
      });
    }

    const references = await validateReferences(data);

    const event = await Event.create({
      title: data.title.trim(),
      description: data.description.trim(),
      category: data.category,
      venue: data.venue.trim(),
      startDate: data.startDate,
      endDate: data.endDate,
      startTime: data.startTime,
      endTime: data.endTime,
      capacity: data.capacity ? Number(data.capacity) : null,
      registrationRequired: Boolean(data.registrationRequired),
      registrationDeadline: data.registrationDeadline || null,
      coordinator: references.coordinator ?? null,
      department: references.department ?? null,
      status: data.status || "draft",
      createdBy: req.user._id,
    });

    const result = await populateEvent(Event.findById(event._id));

    res.status(201).json({
      success: true,
      message: "Event created successfully",
      data: { event: result },
    });
  } catch (error) {
    sendError(res, error);
  }
};

// PUT /api/events/:id
exports.updateEvent = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID",
      });
    }

    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    if (!(await canEditEvent(req.user, event))) {
      return res.status(403).json({
        success: false,
        message: "You may only edit events you created or events covered by your management permission",
      });
    }

    const data = req.body;

    if (data.status !== undefined) {
      return res.status(400).json({
        success: false,
        message: "Use the event status or approval endpoint to change status",
      });
    }

    const fields = [
      "title",
      "description",
      "category",
      "venue",
      "startDate",
      "endDate",
      "startTime",
      "endTime",
      "capacity",
      "registrationRequired",
      "registrationDeadline",
    ];

    for (const field of fields) {
      if (data[field] !== undefined) {
        event[field] = data[field];
      }
    }

    const references = await validateReferences(data);

    if (references.coordinator !== undefined) {
      event.coordinator = references.coordinator;
    }

    if (references.department !== undefined) {
      event.department = references.department;
    }

    validateEventFields({
      title: event.title,
      description: event.description,
      category: event.category,
      venue: event.venue,
      startDate: event.startDate,
      endDate: event.endDate,
      startTime: event.startTime,
      endTime: event.endTime,
      capacity: event.capacity,
      registrationDeadline: event.registrationDeadline,
    });

    const changed = event.isModified();

    await event.save();

    if (changed) {
      await emitEventNotification(event, "updated");
    }

    const updated = await populateEvent(Event.findById(event._id));

    res.status(200).json({
      success: true,
      message: "Event updated successfully",
      data: { event: updated },
    });
  } catch (error) {
    sendError(res, error);
  }
};

// PATCH /api/events/:id/submit
exports.submitEventForApproval = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID",
      });
    }

    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    const isCreator = String(event.createdBy) === String(req.user._id);

    if (!isCreator && !(await userHasEventUpdatePermission(req.user))) {
      return res.status(403).json({
        success: false,
        message: "Only the event creator or an authorized Event Manager can submit this event",
      });
    }

    if (!["draft", "rejected"].includes(event.status)) {
      return res.status(400).json({
        success: false,
        message: "Only draft or rejected events can be submitted for approval",
      });
    }

    const submitted = await Event.findOneAndUpdate(
      {
        _id: event._id,
        status: { $in: ["draft", "rejected"] },
      },
      {
        $set: {
          status: "pending_approval",
          rejectionReason: "",
          rejectedBy: null,
          rejectedAt: null,
        },
      },
      { new: true, runValidators: true }
    );

    if (!submitted) {
      return res.status(409).json({
        success: false,
        message: "Event was already submitted or is no longer eligible for submission",
      });
    }

    res.status(200).json({
      success: true,
      message: "Event submitted for approval",
      data: { event: submitted },
    });
  } catch (error) {
    sendError(res, error);
  }
};
// PATCH /api/events/:id/reject
exports.rejectEvent = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID",
      });
    }

    const reason =
      typeof req.body?.reason === "string"
        ? req.body.reason.trim()
        : "";

    if (reason.length < 5 || reason.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason must contain 5–500 characters",
      });
    }

    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    if (event.status !== "pending_approval") {
      return res.status(400).json({
        success: false,
        message: "Only pending events can be rejected",
      });
    }

    const rejected = await Event.findOneAndUpdate(
      {
        _id: event._id,
        status: "pending_approval",
      },
      {
        $set: {
          status: "rejected",
          rejectionReason: reason,
          rejectedBy: req.user._id,
          rejectedAt: new Date(),
        },
      },
      { new: true, runValidators: true }
    );

    if (!rejected) {
      return res.status(409).json({
        success: false,
        message: "Event is no longer pending approval",
      });
    }

    await emitEventNotification(rejected, "rejected");

    return res.status(200).json({
      success: true,
      message: "Event rejected",
      data: { event: rejected },
    });
  } catch (error) {
    return sendError(res, error);
  }
};

// PATCH /api/events/:id/approve
exports.approveEvent = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID",
      });
    }

    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    if (event.status !== "pending_approval") {
      return res.status(400).json({
        success: false,
        message: "Only pending events can be approved",
      });
    }

    const approved = await Event.findOneAndUpdate(
      {
        _id: event._id,
        status: "pending_approval",
      },
      {
        $set: {
          status: "published",
          rejectionReason: "",
          rejectedBy: null,
          rejectedAt: null,
          approvedBy: req.user._id,
          approvedAt: new Date(),
        },
      },
      { new: true, runValidators: true }
    );

    if (!approved) {
      return res.status(409).json({
        success: false,
        message: "Event is no longer pending approval",
      });
    }

    await emitEventNotification(approved, "approved");

    res.status(200).json({
      success: true,
      message: "Event approved and published successfully",
      data: { event: approved },
    });
  } catch (error) {
    sendError(res, error);
  }
};

// PATCH /api/events/:id/status
exports.updateEventStatus = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID",
      });
    }

    const { status, cancellationReason } = req.body;
    const allowed = ["ongoing", "completed", "cancelled"];

    if (!allowed.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event status transition",
      });
    }

    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    if (!(await canEditEvent(req.user, event))) {
      return res.status(403).json({
        success: false,
        message: "You may only update events you created or events covered by your management permission",
      });
    }

    if (event.status !== "published" && event.status !== "ongoing") {
      return res.status(400).json({
        success: false,
        message: "Only published or ongoing events can change to this status",
      });
    }

    if (status === "ongoing" && event.status !== "published") {
      return res.status(400).json({
        success: false,
        message: "Only published events can be marked ongoing",
      });
    }

    if (status === "completed" && event.status !== "ongoing") {
      return res.status(400).json({
        success: false,
        message: "Only ongoing events can be completed",
      });
    }

    if (status === "cancelled") {
      event.cancellationReason = (cancellationReason || "").trim();
    }

    event.status = status;

    await event.save();
    await emitEventNotification(event, "updated");

    res.status(200).json({
      success: true,
      message: `Event marked ${status}`,
      data: { event },
    });
  } catch (error) {
    sendError(res, error);
  }
};

// DELETE /api/events/:id
exports.deleteEvent = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID",
      });
    }

    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    const isCanonicalAdmin = Boolean(
      req.user?.roles?.includes("admin") && await Role.findCanonicalAdmin()
    );
    const isCoordinator = req.user?.roles?.includes("event_coordinator");

    if (isCoordinator && !isCanonicalAdmin) {
      if (String(event.createdBy) !== String(req.user?._id)) {
        return res.status(403).json({
          success: false,
          message: "Event Coordinators may only delete events they created",
        });
      }

      if (!["draft", "rejected", "pending_approval"].includes(event.status)) {
        return res.status(409).json({
          success: false,
          message: "Published or active events cannot be deleted by an Event Coordinator",
        });
      }
    }

    await event.deleteOne();

    res.status(200).json({
      success: true,
      message: "Event deleted successfully",
    });
  } catch (error) {
    sendError(res, error);
  }
};
