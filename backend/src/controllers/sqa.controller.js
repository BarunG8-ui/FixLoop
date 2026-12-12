
const mongoose = require("mongoose");
const QualityAudit = require("../models/QualityAudit");
const User = require("../models/User");

const VALID_AUDIT_STATUSES = [
  "planned",
  "in_progress",
  "completed",
  "cancelled"
];

const VALID_SEVERITIES = [
  "low",
  "medium",
  "high",
  "critical"
];

const VALID_FINDING_STATUSES = [
  "open",
  "in_progress",
  "resolved",
  "accepted_risk"
];


const getRoles = (req) => Array.isArray(req.user?.roles)
  ? req.user.roles.map(role => String(role).toLowerCase())
  : [];

const hasRole = (req, ...roles) =>
  roles.some(role => getRoles(req).includes(role));

const isSqaManager = (req) =>
  hasRole(req, "admin", "sqa_officer");

const canViewAllSqa = (req) =>
  hasRole(req, "admin", "sqa_officer", "principal");

const sendError = (res, status, message) =>
  res.status(status).json({
    success: false,
    message
  });

const validText = (value, maxLength) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= maxLength;

const validOptionalDate = (value) => {
  if (value === null || value === "") return true;
  return !Number.isNaN(new Date(value).getTime());
};

// ============================================
// GET /api/sqa/assignees
// Return active teachers and staff eligible for finding assignment.
const listSqaAssignees = async (req, res, next) => {
  try {
    const filter = {
      // Match legacy records too; the User schema normalizes new roles/statuses
      // to lowercase, but older imported records may not have been normalized.
      roles: { $in: [/^teacher$/i, /^staff$/i] },
      accountStatus: /^active$/i
    };

    if (req.query.department) {
      if (!mongoose.Types.ObjectId.isValid(req.query.department)) {
        return sendError(res, 400, "Invalid department ID");
      }

      filter.department = req.query.department;
    }

    const assignees = await User.find(filter)
      .select("_id firstName lastName email department")
      .populate("department", "name code")
      .sort({ firstName: 1, lastName: 1 })
      .limit(100)
      .lean();

    return res.status(200).json({
      success: true,
      message: "SQA assignees retrieved successfully",
      data: { assignees }
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/sqa/audits
// List quality audits
// ============================================

const listAudits = async (req, res, next) => {
  try {
    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 20)
    );

    const roles = getRoles(req);
    const userId = req.user?._id;
    const filter = {};
    const scopeConditions = [];

    // SQA managers and Principal have global read access.
    if (!canViewAllSqa(req)) {
      const isDepartmentHead = roles.includes("department_head");
      const isAssignedWorker =
        roles.includes("teacher") || roles.includes("staff");

      if (!isDepartmentHead && !isAssignedWorker) {
        return sendError(res, 403, "You cannot view SQA audits");
      }

      // Combine restrictions when a user has multiple limited roles.
      if (isDepartmentHead) {
        if (!req.user.department) {
          return sendError(
            res,
            403,
            "Your account has no department assigned"
          );
        }
        scopeConditions.push({ department: req.user.department });
      }

      if (isAssignedWorker) {
        scopeConditions.push({ "findings.assignedTo": userId });
      }

      if (scopeConditions.length) {
        filter.$and = scopeConditions;
      }
    }

    if (req.query.status) {
      if (!VALID_AUDIT_STATUSES.includes(req.query.status)) {
        return sendError(res, 400, "Invalid audit status");
      }

      filter.status = req.query.status;
    }

    if (req.query.department) {
      if (!mongoose.Types.ObjectId.isValid(req.query.department)) {
        return sendError(res, 400, "Invalid department ID");
      }

      // A department head cannot query another department.
      if (
        roles.includes("department_head") &&
        String(req.user.department) !== String(req.query.department)
      ) {
        return sendError(
          res,
          403,
          "You cannot view another department's audits"
        );
      }

      filter.department = req.query.department;
    }

    const [audits, total] = await Promise.all([
      QualityAudit.find(filter)
        .populate("department", "name")
        .populate("createdBy", "firstName lastName email")
        .populate("findings.assignedTo", "firstName lastName email")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      QualityAudit.countDocuments(filter)
    ]);

    const visibleAudits = (roles.includes("teacher") || roles.includes("staff"))
      ? audits.map(audit => ({
          ...audit,
          findings: (audit.findings || []).filter(
            finding => String(finding.assignedTo?._id || finding.assignedTo || "") === String(userId)
          )
        }))
      : audits;

    return res.status(200).json({
      success: true,
      message: "Quality audits retrieved successfully",
      data: {
        audits: visibleAudits,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// POST /api/sqa/audits
// Create quality audit
// ============================================

const createAudit = async (req, res, next) => {
  try {
    const {
      title,
      scope,
      objective = "",
      department = null,
      scheduledAt = null
    } = req.body;

    if (!validText(title, 160)) {
      return sendError(res, 400, "A valid audit title is required");
    }

    if (!validText(scope, 3000)) {
      return sendError(res, 400, "A valid audit scope is required");
    }

    if (
      typeof objective !== "string" ||
      objective.length > 3000
    ) {
      return sendError(res, 400, "Invalid audit objective");
    }

    if (
      department !== null &&
      department !== "" &&
      !mongoose.Types.ObjectId.isValid(department)
    ) {
      return sendError(res, 400, "Invalid department ID");
    }

    if (!validOptionalDate(scheduledAt)) {
      return sendError(res, 400, "Invalid scheduled date");
    }

    const audit = await QualityAudit.create({
      title: title.trim(),
      scope: scope.trim(),
      objective: objective.trim(),
      department: department || null,
      scheduledAt: scheduledAt || null,
      status: "planned",
      createdBy: req.user._id
    });

    return res.status(201).json({
      success: true,
      message: "Quality audit created successfully",
      data: { audit }
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// PATCH /api/sqa/audits/:auditId
// Update quality audit
// ============================================

const updateAudit = async (req, res, next) => {
  try {
    const { auditId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(auditId)) {
      return sendError(res, 400, "Invalid audit ID");
    }

    const allowedFields = [
      "title",
      "scope",
      "objective",
      "department",
      "scheduledAt",
      "status"
    ];

    const suppliedFields = Object.keys(req.body);

    if (
      suppliedFields.length === 0 ||
      suppliedFields.some(field => !allowedFields.includes(field))
    ) {
      return sendError(res, 400, "Invalid audit update fields");
    }

    const audit = await QualityAudit.findById(auditId);

    if (!audit) {
      return sendError(res, 404, "Quality audit not found");
    }

    const {
      title,
      scope,
      objective,
      department,
      scheduledAt,
      status
    } = req.body;

    if (
      Object.hasOwn(req.body, "title")
    ) {
      if (!validText(title, 160)) {
        return sendError(res, 400, "Invalid audit title");
      }
      audit.title = title.trim();
    }

    if (Object.hasOwn(req.body, "scope")) {
      if (!validText(scope, 3000)) {
        return sendError(res, 400, "Invalid audit scope");
      }
      audit.scope = scope.trim();
    }

    if (Object.hasOwn(req.body, "objective")) {
      if (typeof objective !== "string" || objective.length > 3000) {
        return sendError(res, 400, "Invalid audit objective");
      }
      audit.objective = objective.trim();
    }

    if (Object.hasOwn(req.body, "department")) {
      if (
        department !== null &&
        department !== "" &&
        !mongoose.Types.ObjectId.isValid(department)
      ) {
        return sendError(res, 400, "Invalid department ID");
      }
      audit.department = department || null;
    }

    if (Object.hasOwn(req.body, "scheduledAt")) {
      if (!validOptionalDate(scheduledAt)) {
        return sendError(res, 400, "Invalid scheduled date");
      }
      audit.scheduledAt = scheduledAt || null;
    }

    if (Object.hasOwn(req.body, "status")) {
      if (!VALID_AUDIT_STATUSES.includes(status)) {
        return sendError(res, 400, "Invalid audit status");
      }

      audit.status = status;

      if (status === "completed") {
        audit.completedAt = audit.completedAt || new Date();
      } else {
        audit.completedAt = null;
      }
    }

    audit.updatedBy = req.user._id;

    await audit.save();

    return res.status(200).json({
      success: true,
      message: "Quality audit updated successfully",
      data: { audit }
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// POST /api/sqa/audits/:auditId/findings
// Add finding
// ============================================

const addFinding = async (req, res, next) => {
  try {
    const { auditId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(auditId)) {
      return sendError(res, 400, "Invalid audit ID");
    }

    const {
      title,
      description = "",
      severity = "medium",
      correctiveAction = "",
      dueDate = null,
      assignedTo = null
    } = req.body;

    if (!validText(title, 160)) {
      return sendError(res, 400, "A valid finding title is required");
    }

    if (!VALID_SEVERITIES.includes(severity)) {
      return sendError(res, 400, "Invalid finding severity");
    }

    if (
      typeof description !== "string" ||
      description.length > 3000 ||
      typeof correctiveAction !== "string" ||
      correctiveAction.length > 3000
    ) {
      return sendError(res, 400, "Invalid finding details");
    }

    if (!validOptionalDate(dueDate)) {
      return sendError(res, 400, "Invalid finding due date");
    }

    if (!isSqaManager(req)) {
      return sendError(res, 403, "Only SQA Officers or Admins can create findings");
    }

    if (assignedTo && !mongoose.Types.ObjectId.isValid(assignedTo)) {
      return sendError(res, 400, "Invalid assignee ID");
    }

    const audit = await QualityAudit.findById(auditId);

    if (!audit) {
      return sendError(res, 404, "Quality audit not found");
    }

    if (assignedTo) {
      const assignee = await User.findOne({
        _id: assignedTo,
        accountStatus: /^active$/i,
        roles: { $in: [/^teacher$/i, /^staff$/i] }
      }).select("_id department roles");

      if (!assignee) {
        return sendError(res, 400, "Assignee must be an active Teacher or Staff member");
      }

      if (
        audit.department &&
        String(audit.department) !== String(assignee.department || "")
      ) {
        return sendError(
          res,
          400,
          "Assignee must belong to the audit department"
        );
      }
    }

    if (audit.status === "completed" || audit.status === "cancelled") {
      return sendError(
        res,
        409,
        "Findings cannot be added to a completed or cancelled audit"
      );
    }

    audit.findings.push({
      title: title.trim(),
      description: description.trim(),
      severity,
      correctiveAction: correctiveAction.trim(),
      dueDate: dueDate || null,
      assignedTo: assignedTo || null,
      status: "open"
    });

    audit.updatedBy = req.user._id;

    await audit.save();

    return res.status(201).json({
      success: true,
      message: "Quality finding added successfully",
      data: {
        auditId: audit._id,
        finding: audit.findings[audit.findings.length - 1]
      }
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// PATCH /api/sqa/audits/:auditId/findings/:findingId
// Update finding
// ============================================

const updateFinding = async (req, res, next) => {
  try {
    const { auditId, findingId } = req.params;

    if (
      !mongoose.Types.ObjectId.isValid(auditId) ||
      !mongoose.Types.ObjectId.isValid(findingId)
    ) {
      return sendError(res, 400, "Invalid audit or finding ID");
    }

    const allowedFields = [
      "title",
      "description",
      "severity",
      "status",
      "correctiveAction",
      "dueDate",
      "assignedTo"
    ];

    const suppliedFields = Object.keys(req.body);

    if (
      suppliedFields.length === 0 ||
      suppliedFields.some(field => !allowedFields.includes(field))
    ) {
      return sendError(res, 400, "Invalid finding update fields");
    }

    const audit = await QualityAudit.findById(auditId);

    if (!audit) {
      return sendError(res, 404, "Quality audit not found");
    }

    if (audit.status === "completed" || audit.status === "cancelled") {
      return sendError(res, 409, "This audit is closed");
    }

    const finding = audit.findings.id(findingId);

    if (!finding) {
      return sendError(res, 404, "Quality finding not found");
    }

    const roles = getRoles(req);
    const isAssignee = String(finding.assignedTo || "") === String(req.user?._id);
    const isAssignedWorker = roles.includes("teacher") || roles.includes("staff");

    if (!isSqaManager(req) && !(isAssignedWorker && isAssignee)) {
      return sendError(res, 403, "You cannot update this finding");
    }

    if (!isSqaManager(req)) {
      const workerFields = ["status", "correctiveAction"];
      if (suppliedFields.some(field => !workerFields.includes(field))) {
        return sendError(res, 403, "Assigned staff can only update status and corrective action");
      }
    }

    const {
      title,
      description,
      severity,
      status,
      correctiveAction,
      dueDate,
      assignedTo
    } = req.body;

    if (Object.hasOwn(req.body, "title")) {
      if (!validText(title, 160)) {
        return sendError(res, 400, "Invalid finding title");
      }
      finding.title = title.trim();
    }

    if (Object.hasOwn(req.body, "description")) {
      if (typeof description !== "string" || description.length > 3000) {
        return sendError(res, 400, "Invalid finding description");
      }
      finding.description = description.trim();
    }

    if (Object.hasOwn(req.body, "severity")) {
      if (!VALID_SEVERITIES.includes(severity)) {
        return sendError(res, 400, "Invalid severity");
      }
      finding.severity = severity;
    }

    if (Object.hasOwn(req.body, "status")) {
      if (!VALID_FINDING_STATUSES.includes(status)) {
        return sendError(res, 400, "Invalid finding status");
      }

      finding.status = status;
      finding.resolvedAt =
        status === "resolved"
          ? finding.resolvedAt || new Date()
          : null;
    }

    if (Object.hasOwn(req.body, "correctiveAction")) {
      if (
        typeof correctiveAction !== "string" ||
        correctiveAction.length > 3000
      ) {
        return sendError(res, 400, "Invalid corrective action");
      }
      finding.correctiveAction = correctiveAction.trim();
    }

    if (Object.hasOwn(req.body, "dueDate")) {
      if (!validOptionalDate(dueDate)) {
        return sendError(res, 400, "Invalid due date");
      }
      finding.dueDate = dueDate || null;
    }

    if (Object.hasOwn(req.body, "assignedTo")) {
      if (assignedTo && !mongoose.Types.ObjectId.isValid(assignedTo)) {
        return sendError(res, 400, "Invalid assignee ID");
      }
      if (assignedTo) {
        const assignee = await User.findOne({
          _id: assignedTo,
          accountStatus: /^active$/i,
          roles: { $in: [/^teacher$/i, /^staff$/i] }
        }).select("_id department");
        if (!assignee) {
          return sendError(res, 400, "Assignee must be an active Teacher or Staff member");
        }
        if (audit.department && String(audit.department) !== String(assignee.department || "")) {
          return sendError(res, 400, "Assignee must belong to the audit department");
        }
      }
      finding.assignedTo = assignedTo || null;
    }

    audit.updatedBy = req.user._id;

    await audit.save();

    return res.status(200).json({
      success: true,
      message: "Quality finding updated successfully",
      data: { finding }
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// GET /api/sqa/reports
// Quality summary report
// ============================================

const getQualityReport = async (req, res, next) => {
  try {
    if (!canViewAllSqa(req)) {
      return sendError(res, 403, "You cannot view global SQA reports");
    }

    const [
      totalAudits,
      auditStatuses,
      findingsByStatus,
      findingsBySeverity,
      recentAudits
    ] = await Promise.all([
      QualityAudit.countDocuments(),

      QualityAudit.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 }
          }
        }
      ]),

      QualityAudit.aggregate([
        { $unwind: "$findings" },
        {
          $group: {
            _id: "$findings.status",
            count: { $sum: 1 }
          }
        }
      ]),

      QualityAudit.aggregate([
        { $unwind: "$findings" },
        {
          $group: {
            _id: "$findings.severity",
            count: { $sum: 1 }
          }
        }
      ]),

      QualityAudit.find()
        .select("title status findings createdAt")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
    ]);

    const findingTotal = findingsByStatus.reduce(
      (sum, item) => sum + item.count,
      0
    );

    const resolvedFindings =
      findingsByStatus.find(item => item._id === "resolved")?.count || 0;

    return res.status(200).json({
      success: true,
      message: "Quality report generated successfully",
      data: {
        overview: {
          totalAudits,
          totalFindings: findingTotal,
          resolvedFindings,
          openFindings:
            findingsByStatus.find(item => item._id === "open")?.count || 0
        },
        auditStatuses,
        findingsByStatus,
        findingsBySeverity,
        recentAudits
      }
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  listSqaAssignees,
  listAudits,
  createAudit,
  updateAudit,
  addFinding,
  updateFinding,
  getQualityReport
};
