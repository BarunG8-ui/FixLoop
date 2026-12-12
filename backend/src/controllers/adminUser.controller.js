
const mongoose = require("mongoose");
const User = require("../models/User");
const Role = require("../models/Role");
const Department = require("../models/Department");
const AuditLog = require("../models/AuditLog");
const crypto = require("node:crypto");
const { sendInstitutionalEmail } = require("../services/email.service");
const { getPrimaryClientUrl } = require("../config/cors");

const hashToken = (value) => crypto.createHash("sha256").update(value).digest("hex");
const actorData = (user) => ({ userId: user._id, name: `${user.firstName} ${user.lastName}`.trim(), email: user.email, roles: user.roles });
async function writeAudit(req, action, user, description) {
  await AuditLog.create({ actor: actorData(req.user), action, resource: "user", resourceId: String(user._id), description, request: { method: req.method, path: req.originalUrl.split("?")[0], ip: req.ip || "", userAgent: req.get("user-agent") || "" }, statusCode: 200 });
}

const ACCOUNT_STATUSES = [
  "active",
  "pending",
  "suspended",
  "disabled",
];

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ==========================================
// 1. GET ALL USERS
// GET /api/admin/users
// ==========================================

const getAllUsers = async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 20)
    );

    const filter = {};

    if (req.query.search) {
      const search = escapeRegex(String(req.query.search).trim());

      filter.$or = [
        { firstName: { $regex: search, $options: "i" } },
        { lastName: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { institutionalId: { $regex: search, $options: "i" } },
      ];
    }

    if (req.query.role) {
      if (!(await Role.exists({ name: req.query.role }))) {
        return res.status(400).json({
          success: false,
          message: "Invalid user role",
        });
      }

      filter.roles = req.query.role;
    }

    if (req.query.status) {
      if (!ACCOUNT_STATUSES.includes(req.query.status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid account status",
        });
      }

      filter.accountStatus = req.query.status;
    }

    if (req.query.department) {
      if (!mongoose.isValidObjectId(req.query.department)) return res.status(400).json({ success: false, message: "Invalid department" });
      filter.department = req.query.department;
    }

    const [users, totalUsers, counts, roleDistribution] = await Promise.all([
      User.find(filter)
        .select("-password")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("department", "name code")
        .lean(),

      User.countDocuments(filter),
      User.aggregate([{ $group: { _id: "$accountStatus", count: { $sum: 1 } } }]),
      User.aggregate([{ $unwind: "$roles" }, { $group: { _id: "$roles", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    ]);

    return res.status(200).json({
      success: true,
      message: "Users retrieved successfully",
      data: {
        users,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(totalUsers / limit),
          totalUsers,
          limit,
        },
        statistics: { total: await User.countDocuments(), statuses: Object.fromEntries(counts.map((item) => [item._id, item.count])), roleDistribution: roleDistribution.map(({ _id, count }) => ({ role: _id, count })) },
      },
    });
  } catch (error) {
    next(error);
  }
};

const createInvitation = async (req, res, next) => {
  let createdUser;
  try {
    const { firstName, lastName, email, institutionalId, phone, role, department } = req.body || {};
    if (![firstName, lastName, email, role].every((value) => typeof value === "string" && value.trim())) return res.status(400).json({ success: false, message: "First name, last name, email and role are required" });
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return res.status(400).json({ success: false, message: "Provide a valid institutional email" });
    if (await User.exists({ email: normalizedEmail })) return res.status(409).json({ success: false, message: "An account with this email already exists" });
    const targetRole = await Role.findOne({ name: role.trim().toLowerCase(), isActive: true }).select("name");
    if (!targetRole) return res.status(400).json({ success: false, message: "Role does not exist or is inactive" });
    let dept = null;
    if (department) {
      if (!mongoose.isValidObjectId(department)) return res.status(400).json({ success: false, message: "Invalid department" });
      dept = await Department.findOne({ _id: department, status: "active" }).select("_id");
      if (!dept) return res.status(400).json({ success: false, message: "Department does not exist or is inactive" });
    }
    if (institutionalId && await User.exists({ institutionalId: institutionalId.trim() })) return res.status(409).json({ success: false, message: "Institutional ID is already assigned" });
    const token = crypto.randomBytes(32).toString("base64url");
    createdUser = await User.create({ firstName: firstName.trim(), lastName: lastName.trim(), email: normalizedEmail, institutionalId: institutionalId?.trim() || undefined, phone: phone?.trim() || undefined, roles: [targetRole.name], department: dept?._id || null, accountStatus: "pending", emailVerified: false, password: crypto.randomBytes(48).toString("base64url"), invitationTokenHash: hashToken(token), invitationExpiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000) });
    const base = getPrimaryClientUrl();
    if (!base) throw new Error("CLIENT_URL is not configured for invitation links");
    await writeAudit(req, "INVITATION_CREATED", createdUser, `Invitation created for ${createdUser.email} with role ${targetRole.name}`);
    await sendInstitutionalEmail({ to: createdUser.email, subject: "Your FixLoop institutional account invitation", title: "Complete your institutional account", message: `Hello ${createdUser.firstName}, you have been invited to FixLoop as ${targetRole.name.replaceAll("_", " ")}. This invitation expires in 72 hours.`, actionUrl: `${base.replace(/\/$/, "")}/accept-invitation?token=${encodeURIComponent(token)}`, actionLabel: "Accept invitation" });
    return res.status(201).json({ success: true, message: "Invitation sent", data: { user: createdUser.toJSON() } });
  } catch (error) {
    if (createdUser?._id) await User.deleteOne({ _id: createdUser._id }).catch(() => {});
    if (error.code === 11000) return res.status(409).json({ success: false, message: "Email or institutional ID is already assigned" });
    if (error.name === "ValidationError") return res.status(400).json({ success: false, message: "Invitation details are invalid", errors: Object.values(error.errors).map(({ message }) => message) });
    return next(error);
  }
};

const resendInvitation = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid user ID" });
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    if (user.accountStatus !== "pending") return res.status(400).json({ success: false, message: "Only pending accounts can receive an invitation" });
    const token = crypto.randomBytes(32).toString("base64url");
    user.invitationTokenHash = hashToken(token);
    user.invitationExpiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
    await user.save();
    try {
      const base = getPrimaryClientUrl();
      if (!base) throw new Error("CLIENT_URL is not configured");
      await sendInstitutionalEmail({ to: user.email, subject: "Your FixLoop invitation has been renewed", title: "Your invitation is ready", message: "Use this link within 72 hours to finish setting up your account.", actionUrl: `${base.replace(/\/$/, "")}/accept-invitation?token=${encodeURIComponent(token)}`, actionLabel: "Accept invitation" });
    } catch (error) {
      user.invitationTokenHash = undefined; user.invitationExpiresAt = null; await user.save(); throw error;
    }
    await writeAudit(req, "INVITATION_RESENT", user, `Invitation resent to ${user.email}`);
    return res.json({ success: true, message: "Invitation resent" });
  } catch (error) { return next(error); }
};

const sendPasswordReset = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid user ID" });
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    const base = getPrimaryClientUrl();
    if (!base) return res.status(503).json({ success: false, message: "Password reset email is not configured" });
    const token = crypto.randomBytes(32).toString("base64url");
    user.passwordResetTokenHash = hashToken(token);
    user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    user.mustChangePassword = true;
    await user.save();
    try {
      await sendInstitutionalEmail({ to: user.email, subject: "FixLoop password reset", title: "Reset your password", message: "An administrator requested a secure password reset. This link expires in 30 minutes and can be used once.", actionUrl: `${base.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`, actionLabel: "Reset password" });
    } catch (error) {
      user.passwordResetTokenHash = undefined; user.passwordResetExpiresAt = null; user.mustChangePassword = false; await user.save();
      return res.status(503).json({ success: false, message: "Password reset email could not be sent" });
    }
    await writeAudit(req, "ADMIN_PASSWORD_RESET_INITIATED", user, `Administrator initiated a password reset for ${user.email}`);
    return res.json({ success: true, message: "Password reset link sent. The user must choose a new password." });
  } catch (error) { return next(error); }
};

const resendStudentVerification = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid user ID" });
    const user = await User.findOne({ _id: req.params.userId, roles: "student", emailVerified: false, accountStatus: { $in: ["active", "pending"] } });
    if (!user) return res.status(404).json({ success: false, message: "Unverified student account not found" });
    const base = getPrimaryClientUrl();
    if (!base) return res.status(503).json({ success: false, message: "Email verification is not configured" });
    const token = crypto.randomBytes(32).toString("base64url");
    user.emailVerificationTokenHash = hashToken(token);
    user.emailVerificationExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    try { await sendInstitutionalEmail({ to: user.email, subject: "Verify your FixLoop email address", title: "Verify your email address", message: "Use this single-use link within 30 minutes to verify your account email.", actionUrl: `${base.replace(/\/$/, "")}/verify-email?token=${encodeURIComponent(token)}`, actionLabel: "Verify email" }); }
    catch (error) { user.emailVerificationTokenHash = undefined; user.emailVerificationExpiresAt = null; await user.save(); return res.status(503).json({ success: false, message: "Verification email could not be sent" }); }
    await writeAudit(req, "VERIFICATION_EMAIL_RESENT", user, `Verification email resent to ${user.email}`);
    return res.json({ success: true, message: "Verification email sent" });
  } catch (error) { return next(error); }
};
// ==========================================
// 2. GET USER BY ID
// GET /api/admin/users/:userId
// ==========================================

const getUserById = async (req, res, next) => {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    const user = await User.findById(userId)
      .select("-password")
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User retrieved successfully",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

const getUserActivity = async (req, res, next) => {
  try {
    const { userId } = req.params;
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ success: false, message: "Invalid user ID" });
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const filter = { $or: [{ resource: "user", resourceId: userId }, { resource: "auth", resourceId: userId }] };
    const [activity, total] = await Promise.all([AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(), AuditLog.countDocuments(filter)]);
    return res.json({ success: true, data: { activity, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } } });
  } catch (error) { return next(error); }
};

// ==========================================
// 3. UPDATE USER ROLES
// PATCH /api/admin/users/:userId/roles
// ==========================================

const updateUserRoles = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { roles } = req.body;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    if (
      !Array.isArray(roles) ||
      roles.length === 0 ||
      !roles.every((role) => typeof role === "string") ||
      new Set(roles).size !== roles.length
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide a valid, non-empty list of unique roles",
      });
    }

    const availableRoles = await Role.find({ name: { $in: roles }, isActive: true }).select("name").lean();
    if (availableRoles.length !== roles.length) {
      return res.status(400).json({ success: false, message: "Every assigned role must exist and be active" });
    }

    // Only an already-authorized canonical Admin may grant Admin to another
    // account. Other role managers can assign ordinary active roles only.
    if (roles.includes("admin")) {
      const callerIsAdmin =
        Array.isArray(req.user.roles) &&
        req.user.roles.includes("admin") &&
        Boolean(await Role.findCanonicalAdmin());
      if (!callerIsAdmin) {
        return res.status(403).json({
          success: false,
          message: "Only a canonical Admin can assign the Admin role",
        });
      }
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user._id.toString() === req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You cannot change your own roles",
      });
    }

    const removingAdmin =
      user.roles.includes("admin") && !roles.includes("admin");

    if (removingAdmin && user.accountStatus === "active") {
      const activeAdmins = await User.countDocuments({
        roles: "admin",
        accountStatus: "active",
      });

      if (activeAdmins <= 1) {
        return res.status(400).json({
          success: false,
          message: "Cannot remove the last active administrator",
        });
      }
    }

    user.roles = roles;
    user.tokenVersion = (user.tokenVersion || 0) + 1;

    await user.save();

    await writeAudit(req, "USER_ROLE_CHANGED", user, `Roles changed to ${roles.join(", ")}`);

    return res.status(200).json({
      success: true,
      message: "User roles updated successfully",
      data: {
        user: user.toJSON(),
      },
    });
  } catch (error) {
    next(error);
  }
};

const updateUserDetails = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid user ID" });
    const allowed = new Set(["firstName", "lastName", "institutionalId", "phone", "department"]);
    const fields = Object.keys(req.body || {});
    if (!fields.length || fields.some((field) => !allowed.has(field))) return res.status(400).json({ success: false, message: "Provide valid account details to update" });
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    for (const field of fields) {
      const value = req.body[field];
      if (field === "department") {
        if (value && !mongoose.isValidObjectId(value)) return res.status(400).json({ success: false, message: "Invalid department" });
        if (value && !(await Department.exists({ _id: value, status: "active" }))) return res.status(400).json({ success: false, message: "Department does not exist or is inactive" });
        user.department = value || null;
        continue;
      }
      if (typeof value !== "string") return res.status(400).json({ success: false, message: `${field} must be a string` });
      const clean = value.trim();
      if (field === "firstName" && (clean.length < 2 || clean.length > 50)) return res.status(400).json({ success: false, message: "First name must contain 2 to 50 characters" });
      if (field === "lastName" && (clean.length < 1 || clean.length > 50)) return res.status(400).json({ success: false, message: "Last name must contain 1 to 50 characters" });
      if (field === "institutionalId" && clean && await User.exists({ institutionalId: clean, _id: { $ne: user._id } })) return res.status(409).json({ success: false, message: "Institutional ID is already assigned" });
      if (field === "institutionalId" && clean.length > 80 || field === "phone" && clean.length > 20) return res.status(400).json({ success: false, message: `${field} is too long` });
      user[field] = clean || (field === "institutionalId" ? undefined : "");
    }
    await user.save();
    await writeAudit(req, "USER_DETAILS_UPDATED", user, `Institutional account details updated (${fields.join(", ")})`);
    return res.json({ success: true, message: "User details updated", data: { user: user.toJSON() } });
  } catch (error) { return next(error); }
};

// ==========================================
// 4. UPDATE USER ACCOUNT STATUS
// PATCH /api/admin/users/:userId/status
// ==========================================

const updateUserStatus = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { accountStatus } = req.body;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    if (!ACCOUNT_STATUSES.includes(accountStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid account status",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (accountStatus === "active" && user.accountStatus === "pending" && (!user.roles.includes("student") || !user.emailVerified)) return res.status(400).json({ success: false, message: "Pending invitations must be accepted by the invited user; student approvals require a verified email" });

    if (
      user._id.toString() === req.user._id.toString() &&
      accountStatus !== "active"
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot deactivate your own account",
      });
    }

    const deactivatingAdmin =
      user.roles.includes("admin") &&
      user.accountStatus === "active" &&
      accountStatus !== "active";

    if (deactivatingAdmin) {
      const activeAdmins = await User.countDocuments({
        roles: "admin",
        accountStatus: "active",
      });

      if (activeAdmins <= 1) {
        return res.status(400).json({
          success: false,
          message: "Cannot deactivate the last active administrator",
        });
      }
    }

    const approvingStudent = user.accountStatus === "pending" && accountStatus === "active" && user.roles.includes("student");
    user.accountStatus = accountStatus;
    user.tokenVersion = (user.tokenVersion || 0) + 1;

    await user.save();

    if (accountStatus === "suspended") sendInstitutionalEmail({ to: user.email, subject: "FixLoop account status update", title: "Your account has been suspended", message: "Your institutional FixLoop account has been suspended. Contact your administrator if you believe this is an error." }).catch((error) => console.error("[EMAIL] Suspension notice delivery failed:", error.message));
    if (accountStatus === "active" && user.emailVerified) sendInstitutionalEmail({ to: user.email, subject: "FixLoop account activated", title: "Your account is active", message: "Your institutional FixLoop account has been activated." }).catch((error) => console.error("[EMAIL] Activation notice delivery failed:", error.message));
    await writeAudit(req, approvingStudent ? "STUDENT_REGISTRATION_APPROVED" : accountStatus === "suspended" ? "USER_SUSPENDED" : "USER_STATUS_CHANGED", user, `Account status changed to ${accountStatus}`);

    return res.status(200).json({
      success: true,
      message: "User account status updated successfully",
      data: {
        user: user.toJSON(),
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllUsers,
  getUserById,
  getUserActivity,
  updateUserRoles,
  updateUserStatus,
  updateUserDetails,
  createInvitation,
  resendInvitation,
  sendPasswordReset,
  resendStudentVerification,
};
