
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Role = require("../models/Role");
const Department = require("../models/Department");
const { getAllowedOrigins } = require("./cors");

let io;

const initializeSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: getAllowedOrigins(),
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // Authenticate socket connections
  io.use(async (socket, next) => {
    try {
      const secret = process.env.JWT_SECRET;

      if (!secret) {
        return next(new Error("Authentication service unavailable"));
      }

      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "");

      if (!token) {
        return next(new Error("Authentication token required"));
      }

      const decoded = jwt.verify(token, secret, {
        issuer: "fixloop-api",
        audience: "fixloop-client",
        algorithms: ["HS256"],
      });

      if (
        !decoded.sub ||
        !Array.isArray(decoded.roles) ||
        !Number.isSafeInteger(decoded.tokenVersion) ||
        decoded.tokenVersion < 0
      ) {
        return next(new Error("Invalid authentication payload"));
      }

      const user = await User.findById(decoded.sub);

      if (!user || user.accountStatus !== "active") {
        return next(new Error("User account is not active"));
      }

      if (decoded.tokenVersion !== (user.tokenVersion ?? 0)) {
        return next(new Error("Session expired. Please log in again."));
      }

      const activeRoles = await Role.find({ name: { $in: user.roles || [] }, isActive: true }).select("name permissions").lean();
      const authorizedRoles = activeRoles
        .filter((role) => role.name !== "anti_ragging_council" || (role.permissions || []).includes("complaints:anti_ragging"))
        .map((role) => role.name);
      if (user.roles?.includes("admin") && await Role.findCanonicalAdmin()) authorizedRoles.push("admin");

      const departmentIds = new Set();
      const canViewDepartmentComplaints = activeRoles.some((role) => (role.permissions || []).includes("complaints:department_oversight"));
      if (canViewDepartmentComplaints) {
        if (user.department) departmentIds.add(user.department.toString());
        const headedDepartments = await Department.find({ head: user._id }).select("_id").lean();
        headedDepartments.forEach((department) => departmentIds.add(department._id.toString()));
      }

      socket.data.user = {
        id: user._id.toString(),
        roles: [...new Set(authorizedRoles)],
        departments: [...departmentIds],
      };

      next();
    } catch (error) {
      console.error("[SOCKET AUTH]", error.message);
      next(new Error("Invalid or expired authentication token"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;

    socket.join(`user:${user.id}`);

    user.roles.forEach((role) => {
      socket.join(`role:${role}`);
    });
    (user.departments || []).forEach((departmentId) => socket.join(`department:${departmentId}`));

    console.log(`[SOCKET] Connected: ${user.id}`);

    socket.emit("connection:success", {
      success: true,
      message: "Connected to FixLoop real-time services",
    });

    socket.on("disconnect", (reason) => {
      console.log(`[SOCKET] Disconnected: ${user.id} | ${reason}`);
    });
  });

  console.log("[SOCKET] Socket.IO initialized");

  return io;
};

const getIO = () => {
  if (!io) {
    throw new Error("Socket.IO has not been initialized");
  }

  return io;
};

module.exports = {
  initializeSocket,
  getIO,
};
