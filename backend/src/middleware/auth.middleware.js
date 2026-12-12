
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Role = require("../models/Role");

// ============================================
// FIXLOOP AUTHENTICATION MIDDLEWARE
// ============================================

const authenticateUser = async (req, res, next) => {
  try {
    const secret = process.env.JWT_SECRET;

    // Check configuration
    if (!secret) {
      console.error("[AUTH] JWT_SECRET missing");

      return res.status(500).json({
        success: false,
        message: "Authentication service is not configured",
      });
    }

    // Check Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required",
      });
    }

    const token = authHeader.slice(7).trim();

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required",
      });
    }

    // Verify JWT
    let decoded;

    try {
      decoded = jwt.verify(token, secret, {
        issuer: "fixloop-api",
        audience: "fixloop-client",
        algorithms: ["HS256"],
      });
    } catch (error) {
      console.warn("[AUTH] JWT verification rejected:", error.name);

      return res.status(401).json({
        success: false,
        message: "Invalid or expired authentication token",
      });
    }

    // Validate payload
    if (
      !decoded ||
      typeof decoded !== "object" ||
      !decoded.sub ||
      !Array.isArray(decoded.roles)
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token payload",
      });
    }

    // Validate token version
    if (
      !Number.isSafeInteger(decoded.tokenVersion) ||
      decoded.tokenVersion < 0
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid session. Please log in again.",
      });
    }

    // Find user
    const user = await User.findById(decoded.sub);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User account not found",
      });
    }

    // Check account status
    if (user.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your account is not active",
      });
    }

    // Check session version
    if (decoded.tokenVersion !== (user.tokenVersion ?? 0)) {
      return res.status(401).json({
        success: false,
        message: "Session expired. Please log in again.",
      });
    }

    // Attach user
    req.user = user;

    return next();

  } catch (error) {
    console.error("[AUTH] Middleware error:", error);
    return next(error);
  }
};

// ============================================
// ROLE AUTHORIZATION
// ============================================

const authorizeRoles = (...allowedRoles) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const roles = (req.user.roles || []).filter((role) => allowedRoles.includes(role));
    const customRoles = roles.filter((role) => role !== "admin");
    const activeRoles = await Role.find({
      name: { $in: customRoles },
      isActive: true,
    }).select("name");
    const canonicalAdmin = roles.includes("admin")
      ? await Role.findCanonicalAdmin()
      : null;

    if (activeRoles.length === 0 && !canonicalAdmin) {
      return res.status(403).json({
        success: false,
        message: "Insufficient permissions",
      });
    }

    return next();
  };
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  authenticateUser,
  authorizeRoles,
};
