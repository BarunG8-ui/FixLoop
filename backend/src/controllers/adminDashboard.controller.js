
const User = require("../models/User");
const Department = require("../models/Department");
const AuditLog = require("../models/AuditLog");

const getDashboardStats = async (req, res, next) => {
  try {
    const staffRoles = [
      "staff",
      "teacher",
      "principal",
      "department_head",
      "event_coordinator",
      "anti_ragging_council",
    ];

    const [
      totalUsers,
      totalStudents,
      totalFaculty,
      totalStaff,
      totalAdministrators,
      activeStaff,
      pendingRegistrations,
      unverifiedAccounts,
      suspendedAccounts,
      activeAccounts,
      recentRegistrations,
      recentLoginActivity,
      recentPasswordResetActivity,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ roles: "student" }),
      User.countDocuments({ roles: "teacher" }),
      User.countDocuments({ roles: "staff" }),
      User.countDocuments({ roles: "admin" }),
      User.countDocuments({ roles: { $in: staffRoles }, accountStatus: "active" }),
      User.countDocuments({ roles: "student", accountStatus: "pending" }),
      User.countDocuments({ emailVerified: false }),
      User.countDocuments({ accountStatus: "suspended" }),
      User.countDocuments({ accountStatus: "active" }),
      User.find().sort({ createdAt: -1 }).limit(8).select("firstName lastName email roles accountStatus createdAt").lean(),
      User.find({ lastLoginAt: { $ne: null } }).sort({ lastLoginAt: -1 }).limit(8).select("firstName lastName email roles lastLoginAt").lean(),
      AuditLog.find({ action: { $in: ["PASSWORD_RESET", "ADMIN_PASSWORD_RESET_INITIATED", "PASSWORD_CHANGED"] } }).sort({ createdAt: -1 }).limit(8).select("actor action resourceId description createdAt").lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: "Dashboard statistics retrieved successfully",
      data: {
        totalUsers,
        totalStudents,
        totalFaculty,
        totalStaff,
        totalAdministrators,
        activeStaff,
        pendingRegistrations,
        unverifiedAccounts,
        suspendedAccounts,
        activeAccounts,
        recentRegistrations,
        recentLoginActivity,
        recentPasswordResetActivity,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Principal dashboard data is limited to institution-wide aggregate counts.
// It intentionally omits total account counts and all user-level records.
const getPrincipalDashboardStats = async (req, res, next) => {
  try {
    const staffRoles = [
      "staff",
      "teacher",
      "principal",
      "department_head",
      "event_coordinator",
      "anti_ragging_council",
    ];

    const [totalStudents, activeStaff, activeDepartments] = await Promise.all([
      User.countDocuments({ roles: "student" }),
      User.countDocuments({ roles: { $in: staffRoles }, accountStatus: "active" }),
      Department.countDocuments({ status: "active" }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Principal dashboard statistics retrieved successfully",
      data: { totalStudents, activeStaff, activeDepartments },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getDashboardStats,
  getPrincipalDashboardStats,
};
