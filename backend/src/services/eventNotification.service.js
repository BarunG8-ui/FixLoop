const User = require("../models/User");
const Department = require("../models/Department");
const Role = require("../models/Role");
const { emitToUser } = require("./realtime.service");
const { USER_ROLES } = require("../models/User");
const crypto = require("node:crypto");
const { getIO } = require("../config/socket");

const sendUnique = (users, eventName, payload) => {
  const ids = new Set(users.filter(Boolean).map((id) => id.toString()));
  for (const id of ids) emitToUser(id, eventName, payload);
};

const emitEventNotification = async (event, type) => {
  try {
    try { getIO(); } catch { return; }
    const recipients = [event.createdBy, event.coordinator];
    if (["approved", "updated"].includes(type) && ["published", "ongoing"].includes(event.status) && event.department) {
      const department = await Department.findById(event.department).select("head").lean();
      const members = await User.find({ accountStatus: "active", $or: [{ department: event.department }, ...(department?.head ? [{ _id: department.head }] : [])] }).select("_id").lean();
      recipients.push(...members.map((member) => member._id));
    } else if (["approved", "updated"].includes(type) && ["published", "ongoing"].includes(event.status)) {
      const roles = await Role.find({ isActive: true, permissions: "events:read" }).select("name").lean();
      if (await Role.findCanonicalAdmin()) roles.push({ name: "admin" });
      const visibleRoles = roles.map((role) => role.name).filter((role) => USER_ROLES.includes(role));
      const members = await User.find({ accountStatus: "active", roles: { $in: visibleRoles } }).select("_id").lean();
      recipients.push(...members.map((member) => member._id));
    }
    sendUnique(recipients, `event:${type}`, {
      eventId: event._id.toString(),
      title: event.title,
      status: event.status,
      department: event.department?.toString?.() || event.department || null,
      notificationId: crypto.randomUUID(),
    });
  } catch (error) {
    console.error("[EVENT NOTIFICATION] Delivery failed:", error.message);
  }
};

const emitAnnouncementNotification = async (announcement, type) => {
  try {
    try { getIO(); } catch { return; }
    let filter = { accountStatus: "active" };
    if (announcement.audienceRoles?.length) {
      const activeRoles = await Role.find({ name: { $in: announcement.audienceRoles.filter((name) => name !== "admin") }, isActive: true }).select("name").lean();
      const audienceRoles = activeRoles.map((role) => role.name);
      if (announcement.audienceRoles.includes("admin") && await Role.findCanonicalAdmin()) audienceRoles.push("admin");
      filter.roles = { $in: audienceRoles };
    }
    if (announcement.department) {
      const department = await Department.findById(announcement.department).select("head").lean();
      filter.$or = [{ department: announcement.department }, ...(department?.head ? [{ _id: department.head }] : [])];
    }
    const recipients = await User.find(filter).select("_id").lean();
    sendUnique(recipients.map((user) => user._id), `announcement:${type}`, {
      announcementId: announcement._id.toString(),
      title: announcement.title,
      department: announcement.department?.toString?.() || announcement.department || null,
      notificationId: crypto.randomUUID(),
    });
  } catch (error) {
    console.error("[ANNOUNCEMENT NOTIFICATION] Delivery failed:", error.message);
  }
};

module.exports = { emitEventNotification, emitAnnouncementNotification };
