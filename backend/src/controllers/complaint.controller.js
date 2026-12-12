
const mongoose = require("mongoose");
const Complaint = require("../models/Complaint");
const User = require("../models/User");
const Department = require("../models/Department");
const ComplaintCategory = require("../models/ComplaintCategory");
const ComplaintSlaPolicy = require("../models/ComplaintSlaPolicy");

const {
  COMPLAINT_STATUSES,
} = require("../models/Complaint");

const {
  emitComplaintAssigned,
  emitComplaintStatusChanged,
  emitComplaintCreated,
  emitComplaintReminder,
} = require("../services/realtime.service");
const {
  getComplaintAccessScope,
  canAccessComplaint,
  buildComplaintVisibilityFilter,
  buildEligibleAssigneeFilter,
  isInDepartmentScope,
} = require("../services/complaintAuthorization.service");
const { ensureDefaultCategories, getSlaPolicy, calculateComplaintDueAt } = require("../services/complaintConfiguration.service");

// ============================================
// FIXLOOP COMPLAINT CONTROLLER
// ============================================

const ELIGIBLE_STAFF_ROLES = [
  "teacher",
  "staff",
  "principal",
  "department_head",
  "anti_ragging_council",
];

const CLOSED_STATUSES = ["resolved", "rejected", "closed"];
const CONFIDENTIAL_CATEGORIES = ["ragging", "harassment", "harassment_discrimination"];

// ============================================
// HELPER: GET CURRENT USER ID
// ============================================

const getUserId = (req) => {
  return req.user?._id || req.user?.id || null;
};

const authorizeComplaintRecord = async (req, res, complaint, options = {}) => {
  const scope = await getComplaintAccessScope(req.user);
  const authorized = canAccessComplaint(
    scope,
    complaint,
    getUserId(req),
    options
  );

  if (!authorized) {
    res.status(403).json({
      success: false,
      message: "You do not have permission to access this complaint",
    });
    return false;
  }

  return true;
};

// ============================================
// HELPER: ADD COMPLAINT HISTORY
// ============================================

const addHistory = (
  complaint,
  action,
  userId,
  description,
  previousStatus = null,
  newStatus = null
) => {
  complaint.history.push({
    action,
    performedBy: userId,
    description,
    previousStatus,
    newStatus,
    createdAt: new Date(),
  });
};

// ============================================
// POST /api/complaints
// SUBMIT NEW COMPLAINT
// ============================================

const createComplaint = async (req, res, next) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const submissionKey = req.get("Idempotency-Key");
    if (submissionKey && (typeof submissionKey !== "string" || submissionKey.length < 8 || submissionKey.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(submissionKey))) return res.status(400).json({ success: false, message: "Invalid Idempotency-Key header" });
    if (submissionKey) {
      const existing = await Complaint.findOne({ submittedBy: userId, submissionKey });
      if (existing) return res.status(200).json({ success: true, duplicate: true, message: "This submission was already recorded", data: { complaint: existing } });
    }

    const {
      title,
      description,
      category,
      priority,
      department,
      stakeholderCategory,
      incidentDate,
      location,
      requestedResolution,
    } = req.body || {};

    if (department) return res.status(400).json({ success: false, message: "Department assignment is handled by authorized institutional staff" });

    if (
      typeof title !== "string" ||
      title.trim().length < 5 ||
      title.trim().length > 150
    ) {
      return res.status(400).json({
        success: false,
        message: "Title must contain 5–150 characters",
      });
    }

    if (
      typeof description !== "string" ||
      description.trim().length < 10 ||
      description.trim().length > 5000
    ) {
      return res.status(400).json({
        success: false,
        message: "Description must contain 10–5000 characters",
      });
    }

    await ensureDefaultCategories();
    const categoryRecord = typeof category === "string" ? await ComplaintCategory.findOne({ slug: category, isActive: true }).lean() : null;
    if (!categoryRecord) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint category",
      });
    }

    const complaintPriority = priority || "medium";

    const stakeholderRoles = {
      students: ["student"],
      teaching_faculty: ["teacher"],
      non_teaching_staff: ["staff"],
      institutional_representative: ["admin", "principal", "department_head"],
    };
    const userRoles = req.user?.roles || [];
    const inferredStakeholder = userRoles.includes("student") ? "students"
      : userRoles.includes("teacher") ? "teaching_faculty"
        : userRoles.includes("staff") ? "non_teaching_staff"
          : userRoles.some((role) => stakeholderRoles.institutional_representative.includes(role)) ? "institutional_representative" : null;
    const selectedStakeholder = stakeholderCategory || inferredStakeholder;
    if (selectedStakeholder && (!stakeholderRoles[selectedStakeholder] || !stakeholderRoles[selectedStakeholder].some((role) => userRoles.includes(role)))) return res.status(403).json({ success: false, message: "Stakeholder category does not match the authenticated account" });
    if (incidentDate !== undefined && incidentDate !== "" && (typeof incidentDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(incidentDate) || Number.isNaN(Date.parse(`${incidentDate}T00:00:00Z`)) || new Date(`${incidentDate}T00:00:00Z`).toISOString().slice(0, 10) !== incidentDate)) return res.status(400).json({ success: false, message: "Incident date must be a valid YYYY-MM-DD date" });
    if (location !== undefined && (typeof location !== "string" || location.trim().length > 200)) return res.status(400).json({ success: false, message: "Location must be 200 characters or fewer" });
    if (requestedResolution !== undefined && (typeof requestedResolution !== "string" || requestedResolution.trim().length > 1000)) return res.status(400).json({ success: false, message: "Requested resolution must be 1000 characters or fewer" });

    if (
      !Complaint.COMPLAINT_PRIORITIES.includes(
        complaintPriority
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint priority",
      });
    }

    if (
      department &&
      !mongoose.Types.ObjectId.isValid(department)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID",
      });
    }

    const complaint = new Complaint({
      title: title.trim(),
      description: description.trim(),
      category,
      stakeholderCategory: selectedStakeholder || undefined,
      incidentDate: incidentDate ? new Date(`${incidentDate}T00:00:00Z`) : null,
      location: location?.trim() || "",
      requestedResolution: requestedResolution?.trim() || "",
      priority: complaintPriority,
      submittedBy: userId,
      department: null,
      status: "submitted",
      workflow: categoryRecord.workflow,
      submissionKey: submissionKey || undefined,
      isConfidential: categoryRecord.isSensitive || categoryRecord.workflow === "anti_ragging",
      dueAt: categoryRecord.workflow === "anti_ragging" ? null : await calculateComplaintDueAt(req.user),
    });

    addHistory(
      complaint,
      "submitted",
      userId,
      "Complaint submitted successfully",
      null,
      "submitted"
    );

    await complaint.save();

    emitComplaintCreated({ complaint });

    await complaint.populate([
      {
        path: "submittedBy",
        select: "firstName lastName email roles",
      },
      {
        path: "department",
        select: "name",
      },
    ]);

    const responseComplaint = complaint.toObject();
    delete responseComplaint.submissionKey;

    return res.status(201).json({
      success: true,
      message: "Complaint submitted successfully",
      data: {
        complaint: responseComplaint,
      },
    });
  } catch (error) {
    const submissionKey = req.get("Idempotency-Key");
    if (error.code === 11000 && submissionKey) {
      const existing = await Complaint.findOne({ submittedBy: getUserId(req), submissionKey });
      if (existing) return res.status(200).json({ success: true, duplicate: true, message: "This submission was already recorded", data: { complaint: existing } });
    }
    return next(error);
  }
};

// ============================================
// GET /api/complaints
// GET COMPLAINT LIST
// ============================================

const getComplaints = async (req, res, next) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const {
      page = 1,
      limit = 10,
      status,
      category,
      priority,
      search,
      workflow,
    } = req.query;

    const currentPage = Math.max(
      1,
      Number.parseInt(page, 10) || 1
    );

    const pageSize = Math.min(
      100,
      Math.max(1, Number.parseInt(limit, 10) || 10)
    );

    const filter = {};
    const visibilityFilter = buildComplaintVisibilityFilter(
      await getComplaintAccessScope(req.user),
      userId
    );
    const combinedConditions = [];

    if (Object.keys(visibilityFilter).length > 0) {
      combinedConditions.push(visibilityFilter);
    }

    if (
      status &&
      COMPLAINT_STATUSES.includes(status)
    ) {
      filter.status = status;
    }

    if (category && await ComplaintCategory.exists({ slug: category, isActive: true })) filter.category = category;

    if (
      priority &&
      Complaint.COMPLAINT_PRIORITIES.includes(priority)
    ) {
      filter.priority = priority;
    }

    if (workflow === "anti_ragging") filter.$or = [{ workflow: "anti_ragging" }, { category: "ragging" }];
    else if (workflow === "standard") filter.$and = [{ workflow: { $ne: "anti_ragging" } }, { category: { $ne: "ragging" } }];

    if (search && typeof search === "string") {
      const safeSearch = search
        .trim()
        .slice(0, 100)
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      if (safeSearch) {
        combinedConditions.push({
          $or: [
            {
              complaintNumber: {
                $regex: safeSearch,
                $options: "i",
              },
            },
            {
              title: {
                $regex: safeSearch,
                $options: "i",
              },
            },
            {
              description: {
                $regex: safeSearch,
                $options: "i",
              },
            },
          ],
        });
      }
    }

    if (filter.$or && combinedConditions.length) {
      const workflowCondition = { $or: filter.$or };
      delete filter.$or;
      combinedConditions.push(workflowCondition);
    }

    if (combinedConditions.length === 1) {
      Object.assign(filter, combinedConditions[0]);
    } else if (combinedConditions.length > 1) {
      filter.$and = combinedConditions;
    }

    const skip = (currentPage - 1) * pageSize;

    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .select("-internalRemarks")
        .populate(
          "submittedBy",
          "firstName lastName email roles"
        )
        .populate(
          "assignedTo",
          "firstName lastName email roles"
        )
        .populate("department", "name")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),

      Complaint.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "Complaints retrieved successfully",
      data: {
        complaints,
        pagination: {
          total,
          page: currentPage,
          limit: pageSize,
          totalPages: Math.ceil(total / pageSize),
          hasNextPage: currentPage * pageSize < total,
          hasPreviousPage: currentPage > 1,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// GET /api/complaints/:id
// GET SINGLE COMPLAINT
// ============================================

const getComplaintById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID",
      });
    }

    const complaint = await Complaint.findById(id);

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found",
      });
    }

    if (!(await authorizeComplaintRecord(req, res, complaint))) return;

    await complaint.populate([
      {
        path: "submittedBy",
        select: "firstName lastName email roles",
      },
      {
        path: "assignedTo",
        select: "firstName lastName email roles department",
      },
      {
        path: "resolvedBy",
        select: "firstName lastName email",
      },
      { path: "department", select: "name" },
      {
        path: "history.performedBy",
        select: "firstName lastName email",
      },
      {
        path: "internalRemarks.performedBy",
        select: "firstName lastName email",
      },
    ]);

    const scope = await getComplaintAccessScope(req.user);
    if (!scope.canViewInternalRemarks) complaint.internalRemarks = [];

    return res.status(200).json({
      success: true,
      message: "Complaint retrieved successfully",
      data: {
        complaint,
      },
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// PATCH /api/complaints/:id/assign
// ASSIGN OR REASSIGN COMPLAINT
// ============================================

const assignComplaint = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const { assignedTo, department } = req.body || {};

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID",
      });
    }

    if (
      !assignedTo ||
      !mongoose.Types.ObjectId.isValid(assignedTo)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid staff member ID is required",
      });
    }

    const complaint = await Complaint.findById(id);

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found",
      });
    }

    if (!(await authorizeComplaintRecord(req, res, complaint, { allowSubmitter: false }))) return;

    if (CLOSED_STATUSES.includes(complaint.status)) {
      return res.status(400).json({
        success: false,
        message: "Closed complaints cannot be reassigned",
      });
    }

    const assignedUser = await User.findOne({
      _id: assignedTo,
      roles: {
        $in: ELIGIBLE_STAFF_ROLES,
      },
      accountStatus: "active",
    }).select(
      "firstName lastName email roles department accountStatus"
    );

    if (!assignedUser) {
      return res.status(400).json({
        success: false,
        message:
          "Selected user is not an active eligible staff member",
      });
    }

    const categoryPolicy = await ComplaintCategory.findOne({ slug: complaint.category }).select("isSensitive workflow").lean();
    const confidential = complaint.isConfidential || categoryPolicy?.isSensitive || complaint.workflow === "anti_ragging" || CONFIDENTIAL_CATEGORIES.includes(complaint.category);
    if (confidential && !assignedUser.roles.includes("anti_ragging_council")) return res.status(400).json({ success: false, message: "Confidential grievances may only be assigned to an authorized Anti-Ragging Council member" });

    if (department && !mongoose.Types.ObjectId.isValid(department)) return res.status(400).json({ success: false, message: "Invalid department ID" });
    const resultingDepartment = department || complaint.department?.toString();
    const assignmentScope = await getComplaintAccessScope(req.user);
    if (assignmentScope.canViewDepartment && !assignmentScope.canViewAll && !isInDepartmentScope(assignmentScope, resultingDepartment)) {
      return res.status(403).json({ success: false, message: "Department Heads may only assign complaints within their authorized department" });
    }
    if (resultingDepartment) {
      if (!mongoose.Types.ObjectId.isValid(resultingDepartment)) return res.status(400).json({ success: false, message: "Invalid department ID" });
      const selectedDepartment = await Department.findOne({ _id: resultingDepartment, status: "active" }).select("_id");
      if (!selectedDepartment) return res.status(400).json({ success: false, message: "Department must be active" });
      if (assignedUser.department?.toString() !== resultingDepartment) return res.status(403).json({ success: false, message: "Assignee must belong to the complaint department" });
      complaint.department = selectedDepartment._id;
    }

    if (complaint.workflow === "anti_ragging" && !assignmentScope.canViewAntiRagging) return res.status(403).json({ success: false, message: "Anti-Ragging Council authorization is required" });

    const previousAssignee = complaint.assignedTo;
    const previousStatus = complaint.status;

    const isReassignment =
      previousAssignee &&
      previousAssignee.toString() !==
        assignedUser._id.toString();

    complaint.assignedTo = assignedUser._id;

    if (
      ["submitted", "under_review"].includes(
        complaint.status
      )
    ) {
      complaint.status = "assigned";
    }

    const staffName = [
      assignedUser.firstName,
      assignedUser.lastName,
    ]
      .filter(Boolean)
      .join(" ");

    const actionDescription = isReassignment
      ? `Complaint reassigned to ${staffName}`
      : `Complaint assigned to ${staffName}`;

    addHistory(
      complaint,
      "assigned",
      userId,
      actionDescription,
      previousStatus,
      complaint.status
    );

    await complaint.save();

    await complaint.populate([
      {
        path: "submittedBy",
        select: "firstName lastName email",
      },
      {
        path: "assignedTo",
        select: "firstName lastName email roles department",
      },
      {
        path: "department",
        select: "name",
      },
    ]);

    if (!(await getComplaintAccessScope(req.user)).canViewInternalRemarks) complaint.internalRemarks = [];

    // Real-time assignment notification
    emitComplaintAssigned({
      complaint,
      assignedTo: assignedUser._id,
      performedBy: userId,
    });

    return res.status(200).json({
      success: true,
      message: isReassignment
        ? "Complaint reassigned successfully"
        : "Complaint assigned successfully",
      data: {
        complaint,
      },
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// PATCH /api/complaints/:id/status
// UPDATE COMPLAINT STATUS
// ============================================

const updateComplaintStatus = async (
  req,
  res,
  next
) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const { status, description } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID",
      });
    }

    const allowedStatuses = [
      "under_review",
      "in_progress",
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status transition",
      });
    }

    const complaint = await Complaint.findById(id);

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found",
      });
    }

    if (!(await authorizeComplaintRecord(req, res, complaint, { allowSubmitter: false }))) return;

    const previousStatus = complaint.status;

    if (CLOSED_STATUSES.includes(previousStatus)) {
      return res.status(400).json({
        success: false,
        message: "Closed complaints cannot be updated",
      });
    }

    if (
      previousStatus === "submitted" &&
      status === "in_progress"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Review the complaint before marking it in progress",
      });
    }

    complaint.status = status;

    addHistory(
      complaint,
      status === "under_review"
        ? "reviewed"
        : "status_changed",
      userId,
      typeof description === "string" &&
        description.trim()
        ? description.trim().slice(0, 1000)
        : `Complaint status changed to ${status}`,
      previousStatus,
      status
    );

    await complaint.save();

    // Real-time status notification
    emitComplaintStatusChanged({
      complaint,
      performedBy: userId,
    });

    return res.status(200).json({
      success: true,
      message: "Complaint status updated successfully",
      data: {
        complaint,
      },
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// PATCH /api/complaints/:id/resolve
// RESOLVE COMPLAINT
// ============================================

const resolveComplaint = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const { resolution } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID",
      });
    }

    if (
      typeof resolution !== "string" ||
      resolution.trim().length < 10 ||
      resolution.trim().length > 3000
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Resolution must contain 10–3000 characters",
      });
    }

    const complaint = await Complaint.findById(id);

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found",
      });
    }

    if (!(await authorizeComplaintRecord(req, res, complaint, { allowSubmitter: false }))) return;

    if (CLOSED_STATUSES.includes(complaint.status)) {
      return res.status(400).json({
        success: false,
        message: "Complaint is already closed",
      });
    }

    const previousStatus = complaint.status;

    complaint.status = "resolved";
    complaint.resolution = resolution.trim();
    complaint.resolvedBy = userId;
    complaint.resolvedAt = new Date();

    addHistory(
      complaint,
      "resolved",
      userId,
      resolution.trim(),
      previousStatus,
      "resolved"
    );

    await complaint.save();

    // Real-time resolution notification
    emitComplaintStatusChanged({
      complaint,
      performedBy: userId,
    });

    return res.status(200).json({
      success: true,
      message: "Complaint resolved successfully",
      data: {
        complaint,
      },
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// PATCH /api/complaints/:id/reject
// REJECT COMPLAINT
// ============================================

const rejectComplaint = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const { rejectionReason } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID",
      });
    }

    if (
      typeof rejectionReason !== "string" ||
      rejectionReason.trim().length < 5 ||
      rejectionReason.trim().length > 1000
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Rejection reason must contain 5–1000 characters",
      });
    }

    const complaint = await Complaint.findById(id);

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found",
      });
    }

    if (!(await authorizeComplaintRecord(req, res, complaint, { allowSubmitter: false }))) return;

    if (CLOSED_STATUSES.includes(complaint.status)) {
      return res.status(400).json({
        success: false,
        message: "Complaint is already closed",
      });
    }

    const previousStatus = complaint.status;

    complaint.status = "rejected";
    complaint.rejectionReason = rejectionReason.trim();

    addHistory(
      complaint,
      "rejected",
      userId,
      rejectionReason.trim(),
      previousStatus,
      "rejected"
    );

    await complaint.save();

    // Real-time rejection notification
    emitComplaintStatusChanged({
      complaint,
      performedBy: userId,
    });

    return res.status(200).json({
      success: true,
      message: "Complaint rejected successfully",
      data: {
        complaint,
      },
    });
  } catch (error) {
    return next(error);
  }
};

const getEligibleAssignees = async (req, res, next) => {
  try {
    const scope = await getComplaintAccessScope(req.user);
    const users = await User.find(buildEligibleAssigneeFilter(scope))
      .select("firstName lastName email roles department")
      .populate("department", "name")
      .sort({ firstName: 1, lastName: 1 })
      .lean();
    return res.status(200).json({ success: true, data: { staff: users } });
  } catch (error) { return next(error); }
};

const getComplaintCategories = async (req, res, next) => {
  try {
    await ensureDefaultCategories();
    const categories = await ComplaintCategory.find(req.query.includeInactive === "true" ? {} : { isActive: true }).sort({ sortOrder: 1, label: 1 }).lean();
    return res.json({ success: true, data: { categories } });
  } catch (error) { return next(error); }
};

const createComplaintCategory = async (req, res, next) => {
  try {
    const { slug, label: categoryLabel, isSensitive = false } = req.body || {};
    if (typeof slug !== "string" || !/^[a-z][a-z0-9_]{1,49}$/.test(slug) || typeof categoryLabel !== "string" || categoryLabel.trim().length < 2 || categoryLabel.trim().length > 80 || typeof isSensitive !== "boolean") return res.status(400).json({ success: false, message: "Provide a valid slug, label and sensitivity flag" });
    const workflow = slug === "ragging" ? "anti_ragging" : "standard";
    const category = await ComplaintCategory.create({ slug, label: categoryLabel.trim(), isSensitive: isSensitive || workflow === "anti_ragging", workflow });
    return res.status(201).json({ success: true, data: { category } });
  } catch (error) { if (error.code === 11000) return res.status(409).json({ success: false, message: "Complaint category key already exists" }); return next(error); }
};

const updateComplaintCategory = async (req, res, next) => {
  try {
    const { slug } = req.params;
    const { label: categoryLabel, isActive, isSensitive } = req.body || {};
    const updates = {};
    if (categoryLabel !== undefined) {
      if (typeof categoryLabel !== "string" || categoryLabel.trim().length < 2 || categoryLabel.trim().length > 80) return res.status(400).json({ success: false, message: "Category label must contain 2–80 characters" });
      updates.label = categoryLabel.trim();
    }
    if (isActive !== undefined) {
      if (typeof isActive !== "boolean") return res.status(400).json({ success: false, message: "isActive must be a boolean" });
      updates.isActive = ["ragging", "harassment", "harassment_discrimination"].includes(slug) || isActive;
    }
    if (isSensitive !== undefined) {
      if (typeof isSensitive !== "boolean") return res.status(400).json({ success: false, message: "isSensitive must be a boolean" });
      updates.isSensitive = ["ragging", "harassment", "harassment_discrimination"].includes(slug) || isSensitive;
    }
    const category = await ComplaintCategory.findOneAndUpdate({ slug }, { $set: updates }, { returnDocument: "after", runValidators: true });
    if (!category) return res.status(404).json({ success: false, message: "Complaint category not found" });
    return res.json({ success: true, data: { category } });
  } catch (error) { return next(error); }
};

const getComplaintConfiguration = async (req, res, next) => {
  try {
    const policy = await getSlaPolicy();
    return res.json({ success: true, data: { policy, note: "UGC timelines are reference defaults only; institution policies are configurable." } });
  } catch (error) { return next(error); }
};

const updateComplaintConfiguration = async (req, res, next) => {
  try {
    const body = req.body || {};
    const numeric = ["studentWorkingDays", "staffWorkingDays", "reminderLeadDays", "escalationAfterDays"];
    const update = {};
    for (const key of numeric) {
      if (body[key] === undefined) continue;
      const max = key.includes("WorkingDays") ? 365 : 90;
      if (!Number.isInteger(body[key]) || body[key] < (key.includes("WorkingDays") ? 1 : 0) || body[key] > max) return res.status(400).json({ success: false, message: `Invalid ${key}` });
      update[key] = body[key];
    }
    if (body.enabled !== undefined) {
      if (typeof body.enabled !== "boolean") return res.status(400).json({ success: false, message: "enabled must be a boolean" });
      update.enabled = body.enabled;
    }
    if (body.holidays !== undefined) {
      if (!Array.isArray(body.holidays) || body.holidays.length > 100 || body.holidays.some(date => !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date)) return res.status(400).json({ success: false, message: "holidays must be an array of valid YYYY-MM-DD dates (maximum 100)" });
      update.holidays = [...new Set(body.holidays)].map(date => new Date(`${date}T00:00:00Z`));
    }
    update.updatedBy = getUserId(req);
    const policy = await ComplaintSlaPolicy.findOneAndUpdate({ key: "main" }, { $set: update, $setOnInsert: { key: "main" } }, { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true });
    return res.json({ success: true, data: { policy } });
  } catch (error) { return next(error); }
};

const getComplaintAnalytics = async (req, res, next) => {
  try {
    const scope = await getComplaintAccessScope(req.user);
    const visibility = buildComplaintVisibilityFilter(scope, getUserId(req));
    const castDepartmentIds = (node) => {
      if (!node || typeof node !== "object") return;
      if (node.department?.$in) node.department.$in = node.department.$in.map((id) => new mongoose.Types.ObjectId(id));
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(castDepartmentIds);
        else if (value && typeof value === "object") castDepartmentIds(value);
      }
    };
    castDepartmentIds(visibility);
    const overdueExpression = {
      $cond: [
        {
          $and: [
            { $ne: ["$dueAt", null] },
            { $lt: ["$dueAt", new Date()] },
            { $not: [{ $in: ["$status", ["resolved", "rejected", "closed"]] }] },
          ],
        },
        1,
        0,
      ],
    };
    const [status, category, department] = await Promise.all([
      Complaint.aggregate([{ $match: visibility }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      Complaint.aggregate([{ $match: visibility }, { $group: { _id: "$category", count: { $sum: 1 } } }]),
      Complaint.aggregate([
        { $match: visibility },
        { $group: { _id: "$department", count: { $sum: 1 }, resolved: { $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] } }, overdue: { $sum: overdueExpression } } },
        { $lookup: { from: "departments", localField: "_id", foreignField: "_id", as: "department" } },
        { $unwind: { path: "$department", preserveNullAndEmptyArrays: true } },
        { $project: { department: { $ifNull: ["$department.name", "Unassigned"] }, count: 1, resolved: 1, overdue: 1 } },
      ]),
    ]);
    return res.json({ success: true, data: { status, category, department } });
  } catch (error) { return next(error); }
};

const addInternalRemark = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = getUserId(req);
    const { description } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid complaint ID" });
    if (typeof description !== "string" || description.trim().length < 2 || description.trim().length > 1000) return res.status(400).json({ success: false, message: "Remark must contain 2–1000 characters" });
    const complaint = await Complaint.findById(id);
    if (!complaint) return res.status(404).json({ success: false, message: "Complaint not found" });
    if (!(await authorizeComplaintRecord(req, res, complaint, { allowSubmitter: false }))) return;
    if (CLOSED_STATUSES.includes(complaint.status)) return res.status(400).json({ success: false, message: "Reopen the complaint before adding a remark" });
    complaint.internalRemarks.push({ performedBy: userId, description: description.trim() });
    await complaint.save();
    return res.status(201).json({ success: true, message: "Internal remark added" });
  } catch (error) { return next(error); }
};

const reopenComplaint = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = getUserId(req);
    const { description } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid complaint ID" });
    if (typeof description !== "string" || description.trim().length < 5 || description.trim().length > 1000) return res.status(400).json({ success: false, message: "Reopen reason must contain 5–1000 characters" });
    const complaint = await Complaint.findById(id);
    if (!complaint) return res.status(404).json({ success: false, message: "Complaint not found" });
    if (!(await authorizeComplaintRecord(req, res, complaint, { allowSubmitter: false }))) return;
    if (!CLOSED_STATUSES.includes(complaint.status)) return res.status(400).json({ success: false, message: "Only closed complaints can be reopened" });
    const previousStatus = complaint.status;
    complaint.status = "under_review";
    complaint.resolvedAt = null;
    complaint.resolvedBy = null;
    complaint.resolution = "";
    complaint.rejectionReason = "";
    addHistory(complaint, "reopened", userId, description.trim(), previousStatus, "under_review");
    await complaint.save();
    emitComplaintStatusChanged({ complaint, performedBy: userId });
    return res.status(200).json({ success: true, message: "Complaint reopened", data: { complaint } });
  } catch (error) { return next(error); }
};

const sendComplaintReminder = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid grievance ID" });
    const complaint = await Complaint.findById(id).select("_id submittedBy status");
    if (!complaint || complaint.submittedBy.toString() !== userId.toString()) return res.status(404).json({ success: false, message: "Grievance not found" });
    if (CLOSED_STATUSES.includes(complaint.status)) return res.status(400).json({ success: false, message: "Reminders are unavailable for closed grievances" });
    const now = new Date();
    const cooldownMs = 24 * 60 * 60 * 1000;
    const cooldownCutoff = new Date(now.getTime() - cooldownMs);
    const claimed = await Complaint.findOneAndUpdate(
      { _id: id, submittedBy: userId, status: { $nin: CLOSED_STATUSES }, $or: [{ lastUserReminderAt: null }, { lastUserReminderAt: { $lte: cooldownCutoff } }] },
      { $set: { lastUserReminderAt: now }, $push: { history: { action: "reminder_sent", performedBy: userId, description: "Grievant sent a follow-up reminder", createdAt: now } } },
      { returnDocument: "after" }
    );
    if (!claimed) return res.status(429).json({ success: false, message: "A reminder was sent recently or the grievance is no longer open" });
    emitComplaintReminder({ complaint: claimed });
    return res.status(201).json({ success: true, message: "Reminder recorded", data: { lastUserReminderAt: claimed.lastUserReminderAt } });
  } catch (error) { return next(error); }
};

const requestComplaintClarification = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const { description } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid grievance ID" });
    if (typeof description !== "string" || description.trim().length < 5 || description.trim().length > 1000) return res.status(400).json({ success: false, message: "Clarification request must contain 5–1000 characters" });
    const complaint = await Complaint.findById(id);
    if (!complaint) return res.status(404).json({ success: false, message: "Grievance not found" });
    if (!(await authorizeComplaintRecord(req, res, complaint, { allowSubmitter: false }))) return;
    if (CLOSED_STATUSES.includes(complaint.status)) return res.status(400).json({ success: false, message: "Closed grievances cannot request clarification" });
    const previousStatus = complaint.status;
    complaint.status = "awaiting_clarification";
    addHistory(complaint, "clarification_requested", userId, description.trim(), previousStatus, complaint.status);
    await complaint.save();
    emitComplaintStatusChanged({ complaint, performedBy: userId });
    return res.status(200).json({ success: true, message: "Clarification requested", data: { complaint } });
  } catch (error) { return next(error); }
};

const closeComplaint = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const { description = "Grievance closed after resolution" } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid grievance ID" });
    if (typeof description !== "string" || description.trim().length < 5 || description.trim().length > 1000) return res.status(400).json({ success: false, message: "Closure note must contain 5–1000 characters" });
    const complaint = await Complaint.findById(id);
    if (!complaint) return res.status(404).json({ success: false, message: "Grievance not found" });
    if (!(await authorizeComplaintRecord(req, res, complaint, { allowSubmitter: false }))) return;
    if (!['resolved', 'rejected'].includes(complaint.status)) return res.status(400).json({ success: false, message: "Only resolved or rejected grievances can be closed" });
    const previousStatus = complaint.status;
    complaint.status = "closed";
    addHistory(complaint, "closed", userId, description.trim(), previousStatus, "closed");
    await complaint.save();
    emitComplaintStatusChanged({ complaint, performedBy: userId });
    return res.status(200).json({ success: true, message: "Grievance closed", data: { complaint } });
  } catch (error) { return next(error); }
};

// ============================================
// EXPORT CONTROLLERS
// ============================================

module.exports = {
  createComplaint,
  getComplaints,
  getComplaintById,
  assignComplaint,
  updateComplaintStatus,
  resolveComplaint,
  rejectComplaint,
  addInternalRemark,
  reopenComplaint,
  sendComplaintReminder,
  requestComplaintClarification,
  closeComplaint,
  getEligibleAssignees,
  getComplaintCategories,
  createComplaintCategory,
  updateComplaintCategory,
  getComplaintConfiguration,
  updateComplaintConfiguration,
  getComplaintAnalytics,
};
