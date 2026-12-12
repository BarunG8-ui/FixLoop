
const mongoose = require("mongoose");
const Department = require("../models/Department");
const User = require("../models/User");
const Complaint = require("../models/Complaint");
const QualityAudit = require("../models/QualityAudit");
const Event = require("../models/Event");
const Role = require("../models/Role");

const isDepartmentHeadScoped = async (user) => {
  const roles = user?.roles || [];
  if (!roles.includes("department_head")) return false;
  if (roles.includes("admin") && await Role.findCanonicalAdmin()) return false;
  return true;
};

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const validateDepartmentHead = async (headId, departmentId = null) => {
  if (!headId) return null;

  if (!mongoose.Types.ObjectId.isValid(headId)) {
    throw new Error("Invalid department head ID.");
  }

  const user = await User.findOne({
    _id: headId,
    roles: "department_head",
    accountStatus: "active",
  }).select("_id firstName lastName email");

  if (!user) {
    throw new Error(
      "Selected department head is not an active eligible user."
    );
  }

  const existingAssignment = await Department.findOne({
    head: headId,
    ...(departmentId
      ? { _id: { $ne: departmentId } }
      : {}),
  }).select("_id name");

  if (existingAssignment) {
    throw new Error(
      `This user is already assigned to ${existingAssignment.name}.`
    );
  }

  return user._id;
};

// CREATE DEPARTMENT
exports.createDepartment = async (req, res) => {
  try {
    const { name, code, description, head, status } = req.body;

    if (!name?.trim() || !code?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Department name and code are required.",
      });
    }

    const existing = await Department.findOne({
      $or: [
        { name: name.trim() },
        { code: code.trim().toUpperCase() },
      ],
    }).collation({ locale: "en", strength: 2 });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Department name or code already exists.",
      });
    }

    const validHead = await validateDepartmentHead(head);

    const department = await Department.create({
      name: name.trim(),
      code: code.trim().toUpperCase(),
      description: description || "",
      head: validHead,
      status: status || "active",
      createdBy: req.user?._id || null,
    });

    const populated = await Department.findById(department._id)
      .populate("head", "firstName lastName email")
      .lean();

    return res.status(201).json({
      success: true,
      message: "Department created successfully.",
      data: populated,
    });
  } catch (error) {
    console.error("Create department error:", error);

    return res.status(error.code === 11000 ? 409 : 400).json({
      success: false,
      message: error.message || "Unable to create department.",
    });
  }
};

// GET ALL DEPARTMENTS
exports.getDepartments = async (req, res) => {
  try {
    const { search, status, page = 1, limit = 10 } = req.query;

    const filter = {};

    if (await isDepartmentHeadScoped(req.user)) {
      filter.head = req.user._id;
    }

    if (search?.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");

      filter.$or = [
        { name: regex },
        { code: regex },
      ];
    }

    if (status && ["active", "inactive"].includes(status)) {
      filter.status = status;
    }

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));

    const [departments, total] = await Promise.all([
      Department.find(filter)
        .populate("head", "firstName lastName email")
        .sort({ createdAt: -1 })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize)
        .lean(),

      Department.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "Departments retrieved successfully.",
      data: {
        departments,
        pagination: {
          total,
          page: currentPage,
          limit: pageSize,
          totalPages: Math.ceil(total / pageSize),
        },
      },
    });
  } catch (error) {
    console.error("Get departments error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve departments.",
    });
  }
};

exports.getDepartmentStaff = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid department ID." });
    const department = await Department.findById(id).select("_id head").lean();
    if (!department) return res.status(404).json({ success: false, message: "Department not found." });
    if (await isDepartmentHeadScoped(req.user) && String(department.head) !== String(req.user._id)) return res.status(403).json({ success: false, message: "You cannot view staff in another department." });
    const staff = await User.find({ department: id, roles: { $in: ["teacher", "staff", "principal", "department_head"] } }).select("firstName lastName email roles accountStatus").sort({ firstName: 1, lastName: 1 }).lean();
    return res.json({ success: true, data: staff });
  } catch (error) { return res.status(500).json({ success: false, message: "Unable to retrieve department staff." }); }
};

// GET ELIGIBLE DEPARTMENT HEADS
exports.getEligibleDepartmentHeads = async (req, res) => {
  try {
    const assignedDepartments = await Department.find({
      head: { $ne: null },
    })
      .select("head")
      .lean();

    const assignedIds = assignedDepartments.map(
      (department) => department.head?.toString()
    ).filter(Boolean);

    const users = await User.find({
      roles: "department_head",
      accountStatus: "active",
    })
      .select("firstName lastName email department")
      .sort({ firstName: 1, lastName: 1 })
      .lean();

    const eligibleUsers = users.map((user) => ({
      ...user,
      assigned: assignedIds.includes(user._id.toString()),
    }));

    return res.status(200).json({
      success: true,
      count: eligibleUsers.length,
      data: eligibleUsers,
    });
  } catch (error) {
    console.error("Get eligible department heads error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve department heads.",
    });
  }
};

// GET SINGLE DEPARTMENT
exports.getDepartmentById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID.",
      });
    }

    const department = await Department.findById(req.params.id)
      .populate("head", "firstName lastName email");

    if (!department) {
      return res.status(404).json({
        success: false,
        message: "Department not found.",
      });
    }

    if (await isDepartmentHeadScoped(req.user) && String(department.head?._id || department.head) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "You cannot view another department." });
    }

    return res.status(200).json({
      success: true,
      data: department,
    });
  } catch (error) {
    console.error("Get department error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve department.",
    });
  }
};

// UPDATE DEPARTMENT
exports.updateDepartment = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID.",
      });
    }

    const { name, code, description, head, status } = req.body;

    const department = await Department.findById(req.params.id);

    if (!department) {
      return res.status(404).json({
        success: false,
        message: "Department not found.",
      });
    }

    const normalizedName = name === undefined ? department.name : name.trim();
    const normalizedCode = code === undefined ? department.code : code.trim().toUpperCase();
    if (name !== undefined || code !== undefined) {
      const duplicate = await Department.findOne({
        _id: { $ne: department._id },
        $or: [{ name: normalizedName }, { code: normalizedCode }],
      }).collation({ locale: "en", strength: 2 });
      if (duplicate) return res.status(409).json({ success: false, message: "Department name or code already exists." });
    }

    if (name !== undefined) {
      if (!name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Department name cannot be empty.",
        });
      }
      department.name = name.trim();
    }

    if (code !== undefined) {
      if (!code.trim()) {
        return res.status(400).json({
          success: false,
          message: "Department code cannot be empty.",
        });
      }
      department.code = code.trim().toUpperCase();
    }

    if (description !== undefined) {
      department.description = description;
    }

    if (head !== undefined) {
      department.head = await validateDepartmentHead(
        head,
        department._id
      );
    }

    if (status !== undefined) {
      if (!["active", "inactive"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid department status.",
        });
      }

      department.status = status;
    }

    await department.save();

    const populated = await Department.findById(department._id)
      .populate("head", "firstName lastName email")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Department updated successfully.",
      data: populated,
    });
  } catch (error) {
    console.error("Update department error:", error);

    return res.status(
      error.code === 11000 ? 409 : 400
    ).json({
      success: false,
      message: error.message || "Unable to update department.",
    });
  }
};

// DELETE DEPARTMENT
exports.deleteDepartment = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID.",
      });
    }

    const department = await Department.findById(req.params.id);

    if (!department) {
      return res.status(404).json({
        success: false,
        message: "Department not found.",
      });
    }

    const assignedUsers = await User.countDocuments({
      department: department._id,
    });

    const [complaints, audits, events] = await Promise.all([
      Complaint.countDocuments({ department: department._id }),
      QualityAudit.countDocuments({ department: department._id }),
      Event.countDocuments({ department: department._id }),
    ]);

    if (assignedUsers > 0 || complaints > 0 || audits > 0 || events > 0 || department.head) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete this department while it has linked users, a department head, or records (users: ${assignedUsers}, complaints: ${complaints}, audits: ${audits}, events: ${events}).`,
      });
    }

    await Department.findByIdAndDelete(department._id);

    return res.status(200).json({
      success: true,
      message: "Department deleted successfully.",
    });
  } catch (error) {
    console.error("Delete department error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete department.",
    });
  }
};
