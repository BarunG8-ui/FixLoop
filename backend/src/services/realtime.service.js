
const { getIO } = require("../config/socket");
const crypto = require("crypto");

// ============================================
// FIXLOOP REAL-TIME SERVICE
// ============================================

const emitToUser = (userId, event, payload) => {
  if (!userId) return;

  try {
    getIO()
      .to(`user:${userId.toString()}`)
      .emit(event, payload);
  } catch (error) {
    console.error("[REALTIME] User event failed:", error.message);
  }
};

const emitToRole = (role, event, payload) => {
  if (!role) return;

  try {
    getIO()
      .to(`role:${role}`)
      .emit(event, payload);
  } catch (error) {
    console.error("[REALTIME] Role event failed:", error.message);
  }
};

const emitToRoleExcept = (role, event, payload, excludedUserIds = []) => {
  if (!role) return;
  try {
    let broadcast = getIO().to(`role:${role}`);
    for (const userId of excludedUserIds.filter(Boolean)) broadcast = broadcast.except(`user:${userId.toString()}`);
    broadcast.emit(event, payload);
  } catch (error) {
    console.error("[REALTIME] Scoped role event failed:", error.message);
  }
};

const emitToDepartmentExcept = (department, event, payload, excludedUserIds = []) => {
  const departmentId = department?._id || department;
  if (!departmentId) return;
  try {
    let broadcast = getIO().to(`department:${departmentId.toString()}`);
    for (const userId of excludedUserIds.filter(Boolean)) broadcast = broadcast.except(`user:${userId.toString()}`);
    broadcast.emit(event, payload);
  } catch (error) {
    console.error("[REALTIME] Department event failed:", error.message);
  }
};

const isSensitiveComplaint = (complaint) => Boolean(
  complaint.isConfidential ||
  ["ragging", "harassment", "harassment_discrimination"].includes(complaint.category) ||
  complaint.workflow === "anti_ragging"
);

const emitToAdmins = (event, payload) => {
  emitToRole("admin", event, payload);
};

const uniqueUsers = (userIds) => [...new Map(userIds.filter(Boolean).map((userId) => [userId.toString(), userId])).values()];

const emitToAll = (event, payload) => {
  try {
    getIO().emit(event, payload);
  } catch (error) {
    console.error("[REALTIME] Broadcast failed:", error.message);
  }
};

// ============================================
// COMPLAINT EVENTS
// ============================================

const emitComplaintAssigned = ({
  complaint,
  assignedTo,
  performedBy,
}) => {
  const payload = {
    complaintId: complaint._id.toString(),
    complaintNumber: complaint.complaintNumber,
    title: complaint.title,
    status: complaint.status,
    assignedTo: assignedTo?.toString(),
    performedBy: performedBy?.toString(),
    createdAt: new Date().toISOString(),
    eventId: crypto.randomUUID(),
  };

  uniqueUsers([assignedTo, complaint.submittedBy]).forEach((userId) => emitToUser(userId, "complaint:assigned", payload));
  const sensitive = isSensitiveComplaint(complaint);
  const excluded = [complaint.submittedBy, assignedTo];
  if (!sensitive) emitToDepartmentExcept(complaint.department, "complaint:updated", payload, excluded);
  emitToRoleExcept("admin", "complaint:updated", payload, excluded);
  if (sensitive) emitToRoleExcept("anti_ragging_council", "complaint:updated", payload, excluded);
  if (complaint.workflow !== "anti_ragging" && complaint.category !== "ragging") emitToRoleExcept("principal", "complaint:updated", payload, excluded);
};

const emitComplaintCreated = ({ complaint }) => {
  const payload = {
    complaintId: complaint._id.toString(),
    complaintNumber: complaint.complaintNumber,
    status: complaint.status,
    createdAt: new Date().toISOString(),
    eventId: crypto.randomUUID(),
  };
  emitToRoleExcept("admin", "complaint:created", payload, [complaint.submittedBy]);
  const sensitive = isSensitiveComplaint(complaint);
  if (!sensitive) emitToDepartmentExcept(complaint.department, "complaint:created", payload, [complaint.submittedBy]);
  if (sensitive) emitToRoleExcept("anti_ragging_council", "complaint:created", payload, [complaint.submittedBy]);
  if (complaint.workflow !== "anti_ragging" && complaint.category !== "ragging") emitToRoleExcept("principal", "complaint:created", payload, [complaint.submittedBy]);
};

const emitComplaintStatusChanged = ({
  complaint,
  performedBy,
}) => {
  const payload = {
    complaintId: complaint._id.toString(),
    complaintNumber: complaint.complaintNumber,
    title: complaint.title,
    status: complaint.status,
    performedBy: performedBy?.toString(),
    createdAt: new Date().toISOString(),
    eventId: crypto.randomUUID(),
  };

  const participants = [complaint.submittedBy, complaint.assignedTo].filter((value, index, values) => value && values.findIndex((candidate) => candidate?.toString() === value?.toString()) === index);
  emitToRoleExcept("admin", "complaint:status_changed", payload, participants);
  const sensitive = isSensitiveComplaint(complaint);
  if (sensitive) emitToRoleExcept("anti_ragging_council", "complaint:status_changed", payload, participants);
  if (!sensitive) emitToDepartmentExcept(complaint.department, "complaint:status_changed", payload, participants);
  if (complaint.workflow !== "anti_ragging" && complaint.category !== "ragging") emitToRoleExcept("principal", "complaint:status_changed", payload, participants);

  uniqueUsers(participants).forEach((userId) => emitToUser(userId, "complaint:status_changed", payload));
};

const emitComplaintReminder = ({ complaint }) => {
  const payload = { complaintId: complaint._id.toString(), complaintNumber: complaint.complaintNumber, dueAt: complaint.dueAt, status: complaint.status, eventId: crypto.randomUUID() };
  uniqueUsers([complaint.submittedBy, complaint.assignedTo]).forEach((userId) => emitToUser(userId, "complaint:reminder", payload));
};

const emitComplaintEscalated = ({ complaint }) => {
  const payload = { complaintId: complaint._id.toString(), complaintNumber: complaint.complaintNumber, status: complaint.status, escalatedAt: complaint.escalatedAt, eventId: crypto.randomUUID() };
  emitToAdmins("complaint:escalated", payload);
  const sensitive = isSensitiveComplaint(complaint);
  if (sensitive) emitToRole("anti_ragging_council", "complaint:escalated", payload);
  if (!sensitive) emitToDepartmentExcept(complaint.department, "complaint:escalated", payload);
  if (complaint.workflow !== "anti_ragging" && complaint.category !== "ragging") emitToRole("principal", "complaint:escalated", payload);
};

module.exports = {
  emitToUser,
  emitToRole,
  emitToRoleExcept,
  emitToDepartmentExcept,
  emitToAdmins,
  emitToAll,
  emitComplaintAssigned,
  emitComplaintCreated,
  emitComplaintReminder,
  emitComplaintEscalated,
  emitComplaintStatusChanged,
};
