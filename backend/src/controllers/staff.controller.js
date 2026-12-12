
const mongoose = require("mongoose");
const User = require("../models/User");
const Department = require("../models/Department");
const Role = require("../models/Role");

const STAFF_ROLES = ["teacher", "staff", "principal", "department_head"];
const STATUSES = ["active", "pending", "suspended", "disabled"];

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

async function isCanonicalAdmin(user) {
  return Boolean(
    user?.roles?.includes("admin") && await Role.findCanonicalAdmin()
  );
}

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function getDepartmentId(id) {
  if (!id) return null;

  if (!validId(id)) {
    const error = new Error("Invalid department ID");
    error.status = 400;
    throw error;
  }

  const department = await Department.findById(id).select("_id status");

  if (!department) {
    const error = new Error("Department not found");
    error.status = 404;
    throw error;
  }

  if (department.status !== "active") {
    const error = new Error("Cannot assign staff to an inactive department");
    error.status = 400;
    throw error;
  }

  return department._id;
}

function sendError(res, error) {
  return res.status(error.status || 500).json({
    success: false,
    message: error.message || "Something went wrong",
  });
}

// GET /api/staff
exports.getStaff = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
    const search = (req.query.search || "").trim();
    const { role, status, department } = req.query;

    const filter = {
      roles: { $in: STAFF_ROLES },
    };

    // Department Heads can only browse staff assigned to departments they head.
    // Resolve scope from the department record rather than trusting query input.
    const isDepartmentHead = (req.user?.roles || []).includes("department_head");
    const headedDepartments = isDepartmentHead
      ? await Department.find({ head: req.user._id }).distinct("_id")
      : null;

    if (isDepartmentHead) {
      if (department && !headedDepartments.some((id) => id.toString() === department)) {
        return res.status(403).json({ success: false, message: "You cannot view staff in another department." });
      }
      filter.department = department || { $in: headedDepartments };
    }

    if (role) {
      if (!STAFF_ROLES.includes(role)) {
        return res.status(400).json({
          success: false,
          message: "Invalid staff role filter",
        });
      }
      filter.roles = role;
    }

    if (status) {
      if (!STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid account status filter",
        });
      }
      filter.accountStatus = status;
    }

    if (department) {
      if (!validId(department)) {
        return res.status(400).json({
          success: false,
          message: "Invalid department filter",
        });
      }
      filter.department = department;
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { firstName: regex },
        { lastName: regex },
        { email: regex },
        { phone: regex },
      ];
    }

    const [staff, total, active, inactive] = await Promise.all([
      User.find(filter)
        .select("-password")
        .populate("department", "name code")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      User.countDocuments(filter),
      User.countDocuments({
        roles: { $in: STAFF_ROLES },
        accountStatus: "active",
        ...(isDepartmentHead ? { department: { $in: headedDepartments } } : {}),
      }),
      User.countDocuments({
        roles: { $in: STAFF_ROLES },
        accountStatus: { $in: ["pending", "suspended", "disabled"] },
        ...(isDepartmentHead ? { department: { $in: headedDepartments } } : {}),
      }),
    ]);

    res.status(200).json({
      success: true,
      message: "Staff records retrieved successfully",
      data: {
        staff,
        statistics: {
          total: await User.countDocuments({
            roles: { $in: STAFF_ROLES },
            ...(isDepartmentHead ? { department: { $in: headedDepartments } } : {}),
          }),
          active,
          inactive,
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

// GET /api/staff/:staffId
exports.getStaffById = async (req, res) => {
  try {
    if (!validId(req.params.staffId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff ID",
      });
    }

    const scope = (req.user?.roles || []).includes("department_head")
      ? { department: { $in: await Department.find({ head: req.user._id }).distinct("_id") } }
      : {};
    const staff = await User.findOne({
      _id: req.params.staffId,
      roles: { $in: STAFF_ROLES },
      ...scope,
    })
      .select("-password")
      .populate("department", "name code");

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found",
      });
    }

    res.status(200).json({
      success: true,
      data: { staff },
    });
  } catch (error) {
    sendError(res, error);
  }
};

// POST /api/staff
exports.createStaff = async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      email,
      password,
      phone,
      role,
      department,
      accountStatus = "active",
    } = req.body;

    if (
      !firstName?.trim() ||
      !lastName?.trim() ||
      !email?.trim() ||
      !password ||
      !role
    ) {
      return res.status(400).json({
        success: false,
        message: "First name, last name, email, password and role are required",
      });
    }

    if (!STAFF_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff role",
      });
    }

    if (role === "principal" && !(await isCanonicalAdmin(req.user))) {
      return res.status(403).json({
        success: false,
        message: "Only the canonical Super Admin can create a Principal account",
      });
    }

    if (!STATUSES.includes(accountStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid account status",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (await User.exists({ email: normalizedEmail })) {
      return res.status(409).json({
        success: false,
        message: "This email is already registered",
      });
    }

    const departmentId = await getDepartmentId(department);

    const user = await User.create({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: normalizedEmail,
      password,
      phone: phone?.trim() || undefined,
      roles: [role],
      department: departmentId,
      accountStatus,
    });

    const result = await User.findById(user._id)
      .select("-password")
      .populate("department", "name code");

    res.status(201).json({
      success: true,
      message: "Staff account created successfully",
      data: { staff: result },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This email is already registered",
      });
    }
    sendError(res, error);
  }
};

// PATCH /api/staff/:staffId
exports.updateStaff = async (req, res) => {
  try {
    const { staffId } = req.params;

    if (!validId(staffId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff ID",
      });
    }

    const staff = await User.findOne({
      _id: staffId,
      roles: { $in: STAFF_ROLES },
    });

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found",
      });
    }

    if (
      staff.roles.includes("principal") &&
      !(await isCanonicalAdmin(req.user))
    ) {
      return res.status(403).json({
        success: false,
        message: "Only the canonical Super Admin can manage a Principal account",
      });
    }

    const {
      firstName,
      lastName,
      email,
      phone,
      role,
      department,
      accountStatus,
    } = req.body;

    if (role !== undefined && !STAFF_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff role",
      });
    }

    if (role === "principal" && !(await isCanonicalAdmin(req.user))) {
      return res.status(403).json({
        success: false,
        message: "Only the canonical Super Admin can assign the Principal role",
      });
    }

    if (accountStatus !== undefined && !STATUSES.includes(accountStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid account status",
      });
    }

    if (email !== undefined) {
      const normalizedEmail = email.trim().toLowerCase();

      const duplicate = await User.exists({
        email: normalizedEmail,
        _id: { $ne: staffId },
      });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: "This email is already registered",
        });
      }

      staff.email = normalizedEmail;
    }

    if (firstName !== undefined) staff.firstName = firstName.trim();
    if (lastName !== undefined) staff.lastName = lastName.trim();
    if (phone !== undefined) staff.phone = phone.trim();

    let invalidateTokens = false;

    if (role !== undefined) {
      if (staff.roles.length !== 1 || staff.roles[0] !== role) {
        invalidateTokens = true;
      }
      staff.roles = [role];
    }

    if (department !== undefined) {
      staff.department = await getDepartmentId(department);
    }

    if (accountStatus !== undefined) {
      if (staff.accountStatus !== accountStatus) {
        invalidateTokens = true;
      }
      staff.accountStatus = accountStatus;
    }

    if (invalidateTokens) {
      staff.tokenVersion = (staff.tokenVersion || 0) + 1;
    }

    await staff.save();

    const updated = await User.findById(staff._id)
      .select("-password")
      .populate("department", "name code");

    res.status(200).json({
      success: true,
      message: "Staff member updated successfully",
      data: { staff: updated },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This email is already registered",
      });
    }
    sendError(res, error);
  }
};

// PATCH /api/staff/:staffId/status
exports.updateStaffStatus = async (req, res) => {
  try {
    const { staffId } = req.params;
    const { accountStatus } = req.body;

    if (!validId(staffId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff ID",
      });
    }

    if (!STATUSES.includes(accountStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid account status",
      });
    }

    const staff = await User.findOne({
      _id: staffId,
      roles: { $in: STAFF_ROLES },
    });

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found",
      });
    }

    if (
      staff.roles.includes("principal") &&
      !(await isCanonicalAdmin(req.user))
    ) {
      return res.status(403).json({
        success: false,
        message: "Only the canonical Super Admin can manage a Principal account",
      });
    }

    if (String(staff._id) === String(req.user._id)) {
      return res.status(400).json({
        success: false,
        message: "You cannot change your own account status",
      });
    }

    staff.accountStatus = accountStatus;
    staff.tokenVersion = (staff.tokenVersion || 0) + 1;
    await staff.save();

    res.status(200).json({
      success: true,
      message: "Staff account status updated successfully",
      data: {
        staffId: staff._id,
        accountStatus: staff.accountStatus,
      },
    });
  } catch (error) {
    sendError(res, error);
  }
};
