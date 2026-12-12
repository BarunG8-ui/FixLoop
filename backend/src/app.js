
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const { createRateLimiter, AUTH_RATE_LIMITED_ROUTES } = require("./middleware/rateLimit");
const { getAllowedOrigins } = require("./config/cors");

const { auditActivity } = require("./middleware/audit.middleware");

// ==========================================
// 1. IMPORT ROUTES
// ==========================================

// Authentication
const authRoutes = require("./routes/auth.routes");
const testRoutes = require("./routes/test.routes");

// Administration
const adminUserRoutes = require("./routes/adminUser.routes");
const adminDashboardRoutes = require("./routes/adminDashboard.routes");

// Permissions and roles
const permissionRoutes = require("./routes/permission.routes");

// Campus management
const departmentRoutes = require("./routes/department.routes");
const staffRoutes = require("./routes/staff.routes");
const eventRoutes = require("./routes/event.routes");
const announcementRoutes = require("./routes/announcement.routes");

// System management
const auditLogRoutes = require("./routes/auditLog.routes");
const settingsRoutes = require("./routes/settings.routes");
const analyticsRoutes = require("./routes/analytics.routes");

// Grievance management
const complaintRoutes = require("./routes/complaint.routes");

// Software Quality Assurance
const sqaRoutes = require("./routes/sqa.routes");
const academicRoutes = require("./routes/academic.routes");
const timetableRoutes = require("./routes/timetable.routes");
const attendanceRoutes = require("./routes/attendance.routes");

// ==========================================
// 2. INITIALIZE EXPRESS
// ==========================================

const app = express();

// Only trust the explicitly configured number of proxy hops. Keep the default
// (direct client IP) when this service is not behind a known proxy chain.
if (process.env.TRUST_PROXY_HOPS !== undefined) {
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS);
  if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 10) {
    throw new Error("TRUST_PROXY_HOPS must be an integer from 0 to 10");
  }
  app.set("trust proxy", trustProxyHops);
}

// ==========================================
// 3. SECURITY MIDDLEWARE
// ==========================================

app.use(helmet());

// ==========================================
// 4. CORS CONFIGURATION
// ==========================================

app.use(
  cors({
    origin: getAllowedOrigins(),
    credentials: true,
    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS"
    ],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Idempotency-Key"
    ],
    exposedHeaders: ["Retry-After"],
  })
);

// ==========================================
// 5. REQUEST LOGGING
// ==========================================

if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// ==========================================
// 6. REQUEST PARSING
// ==========================================

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ==========================================
// 7. AUDIT ACTIVITY MIDDLEWARE
// ==========================================

app.use(auditActivity);

// ==========================================
// 8. API RATE LIMITING
// ==========================================

app.use("/api", createRateLimiter({
  name: "api-global",
  limitEnv: "API_RATE_LIMIT",
  windowEnv: "API_RATE_WINDOW_MS",
  defaultLimit: 200,
  message: "The API request limit has been reached. Wait before trying again.",
  // Credential endpoints have their own stricter, independent policies.
  skip: (req) => AUTH_RATE_LIMITED_ROUTES.has(`${req.method} ${req.path}`),
}));

// ==========================================
// 9. ROOT ROUTE
// ==========================================

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to FixLoop API",
    version: "1.0.0"
  });
});

// ==========================================
// 10. HEALTH CHECK
// ==========================================

app.get("/api/health", (req, res) => {
  const databaseState = mongoose.connection.readyState;

  res.status(databaseState === 1 ? 200 : 503).json({
    success: databaseState === 1,
    application: "FixLoop API",
    database:
      databaseState === 1
        ? "Connected"
        : "Disconnected",
    environment: process.env.NODE_ENV || "development",
    timestamp: new Date().toISOString()
  });
});

// ==========================================
// 11. API ROUTE REGISTRATION
// ==========================================

// Authentication
app.use("/api/auth", authRoutes);

// Role-based access test routes are intentionally unavailable in production.
if (process.env.NODE_ENV !== "production") {
  app.use("/api/test", testRoutes);
}

// User permissions and RBAC
app.use("/api/permissions", permissionRoutes);

// Department management
app.use("/api/departments", departmentRoutes);

// Staff and faculty management
app.use("/api/staff", staffRoutes);

// Campus event management
app.use("/api/events", eventRoutes);
app.use("/api/announcements", announcementRoutes);

// Admin user management
app.use("/api/admin", adminUserRoutes);

// Admin dashboard
app.use("/api/admin/dashboard", adminDashboardRoutes);

// Audit logs
app.use("/api/audit-logs", auditLogRoutes);

// System settings
app.use("/api/settings", settingsRoutes);

// Analytics and reports
app.use("/api/analytics", analyticsRoutes);

// Grievance and complaint management
app.use("/api/complaints", complaintRoutes);

// ==========================================
// 12. SOFTWARE QUALITY ASSURANCE
// ==========================================

app.use("/api/sqa", sqaRoutes);
app.use("/api/academics", academicRoutes);
app.use("/api/timetable", timetableRoutes);
app.use("/api/attendance", attendanceRoutes);

// ==========================================
// 13. API NOT FOUND HANDLER
// ==========================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found"
  });
});

// ==========================================
// 14. GLOBAL ERROR HANDLER
// ==========================================

app.use((err, req, res, next) => {
  console.error("Application Error:", err);

  if (res.headersSent) {
    return next(err);
  }

  const statusCode =
    Number.isInteger(err.status) &&
    err.status >= 400 &&
    err.status < 600
      ? err.status
      : 500;

  return res.status(statusCode).json({
    success: false,
    message:
      process.env.NODE_ENV === "development"
        ? err.message
        : statusCode >= 500
          ? "Internal server error"
          : err.message
  });
});

// ==========================================
// 15. EXPORT APPLICATION
// ==========================================

module.exports = app;
