
const mongoose = require("mongoose");
const AuditLog = require("../models/AuditLog");

const WRITE_METHODS = new Set([
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
]);

const ACTION_NAMES = {
  POST: "CREATE",
  PUT: "UPDATE",
  PATCH: "UPDATE",
  DELETE: "DELETE",
};

const auditActivity = (req, res, next) => {
  if (!WRITE_METHODS.has(req.method)) {
    return next();
  }

  res.once("finish", () => {
    // Record only successful authenticated requests.
    if (
      res.statusCode < 200 ||
      res.statusCode >= 300 ||
      !req.user
    ) {
      return;
    }

    const path = (req.originalUrl || req.url || "")
      .split("?")[0];

    // Do not record changes to audit-log endpoints themselves.
    if (path.startsWith("/api/audit-logs")) {
      return;
    }

    const segments = path
      .split("/")
      .filter(Boolean);

    const resourceSegments = segments.filter(
      (segment) => !["api", "admin"].includes(segment.toLowerCase())
    );

    const resource =
      resourceSegments.find(
        (segment) =>
          !/^[a-f\d]{24}$/i.test(segment) &&
          !/^\d+$/.test(segment)
      ) || "unknown";

    const resourceId =
      resourceSegments.find(
        (segment) =>
          /^[a-f\d]{24}$/i.test(segment) ||
          /^\d+$/.test(segment)
      ) || "";

    const user = req.user;

    const actorName =
      user.name ||
      user.fullName ||
      [user.firstName, user.lastName]
        .filter(Boolean)
        .join(" ") ||
      user.email ||
      "Unknown User";

    const action = ACTION_NAMES[req.method];

    const logEntry = {
      actor: {
        userId: mongoose.Types.ObjectId.isValid(user._id)
          ? user._id
          : null,
        name: actorName,
        email: user.email || "",
        roles: Array.isArray(user.roles) ? user.roles : [],
      },

      action,
      resource,
      resourceId,

      description: `${action} operation on ${resource}`,

      request: {
        method: req.method,
        path,
        ip: req.ip || "",
        userAgent: req.get("user-agent") || "",
      },

      statusCode: res.statusCode,
    };

    AuditLog.create(logEntry).catch((error) => {
      console.error("[AUDIT] Failed to save activity:", error.message);
    });
  });

  next();
};

module.exports = {
  auditActivity,
};
