
const Role = require("../models/Role");
const requireCanonicalAdmin = async (req, res, next) => {
  try {
    if (!req.user || !(req.user.roles || []).includes("admin") || !(await Role.findCanonicalAdmin())) return res.status(403).json({ success: false, message: "Canonical Super Admin access is required" });
    return next();
  } catch (error) { return next(error); }
};

const {
  ALL_PERMISSIONS,
} = require("../config/permissions");

/**
 * Database-backed permission authorization.
 *
 * Requires authenticateUser to run first.
 */
const requirePermission = (permission) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      if (
        typeof permission !== "string" ||
        !ALL_PERMISSIONS.includes(permission)
      ) {
        return res.status(500).json({
          success: false,
          message: "Permission configuration error",
        });
      }

      const userRoles = req.user.roles || [];

      if (userRoles.includes("admin")) {
        const adminRole = await Role.findCanonicalAdmin();
        if (adminRole) return next();
      }

      // Admin-name claims are not role grants. Wildcards from any noncanonical
      // role are ignored even if legacy data contains one.
      const roles = await Role.find({
        name: { $in: userRoles.filter((name) => name !== "admin") },
        isActive: true,
      }).select("name permissions");

      const permissions = new Set();

      roles.forEach((role) => {
        role.permissions.forEach((item) => {
          if (item !== "*") permissions.add(item);
        });
      });

      if (!permissions.has(permission)) {
        return res.status(403).json({
          success: false,
          message:
            "You do not have permission to perform this action",
          requiredPermission: permission,
        });
      }

      return next();
    } catch (error) {
      console.error("[PERMISSION] Authorization error:", error);
      return next(error);
    }
  };
};

module.exports = {
  requirePermission,
  requireCanonicalAdmin,
};
