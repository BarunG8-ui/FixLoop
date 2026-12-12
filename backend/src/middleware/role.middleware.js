
const Role = require("../models/Role");

const authorizeRoles = (...allowedRoles) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const userRoles = req.user.roles || [];

      const matchingRoles = allowedRoles.filter((role) => userRoles.includes(role));
      const customRoles = matchingRoles.filter((role) => role !== "admin");
      const activeRoles = await Role.find({
        name: { $in: customRoles },
        isActive: true,
      }).select("name");
      const canonicalAdmin = matchingRoles.includes("admin")
        ? await Role.findCanonicalAdmin()
        : null;
      const hasPermission = activeRoles.length > 0 || Boolean(canonicalAdmin);

      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to access this resource",
        });
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

module.exports = { authorizeRoles };
