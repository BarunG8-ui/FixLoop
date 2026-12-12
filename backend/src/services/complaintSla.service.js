const Complaint = require("../models/Complaint");
const { getSlaPolicy, addWorkingDays } = require("./complaintConfiguration.service");
const { emitComplaintReminder, emitComplaintEscalated } = require("./realtime.service");

const OPEN = { $nin: ["resolved", "rejected", "closed"] };

async function runComplaintSlaSweep(now = new Date(), options = {}) {
  const policy = options.policyOverride || await getSlaPolicy();
  if (!policy.enabled) return { reminders: 0, escalations: 0 };
  const query = { status: OPEN, dueAt: { $ne: null }, $or: [{ reminderSentAt: null }, { escalatedAt: null }] };
  if (options.complaintIds) query._id = { $in: options.complaintIds };
  const pending = await Complaint.find(query);
  let reminders = 0;
  let escalations = 0;
  for (const complaint of pending) {
    const reminderAt = addWorkingDays(complaint.dueAt, -policy.reminderLeadDays, policy.holidays);
    if (policy.reminderLeadDays > 0 && !complaint.reminderSentAt && now >= reminderAt && now <= complaint.dueAt) {
      const claimed = await Complaint.findOneAndUpdate(
        { _id: complaint._id, reminderSentAt: null, dueAt: { $gte: now }, status: OPEN },
        { $set: { reminderSentAt: now }, $push: { history: { action: "reminder_sent", actorType: "system", description: `Deadline reminder sent for ${complaint.complaintNumber}`, createdAt: now } } },
        { returnDocument: "after" }
      );
      if (claimed) { emitComplaintReminder({ complaint: claimed }); reminders += 1; }
    }
    const escalationAt = addWorkingDays(complaint.dueAt, policy.escalationAfterDays, policy.holidays);
    if (!complaint.escalatedAt && now > escalationAt) {
      const claimed = await Complaint.findOneAndUpdate(
        { _id: complaint._id, escalatedAt: null, dueAt: { $lt: addWorkingDays(now, 1, policy.holidays) }, status: OPEN },
        { $set: { escalatedAt: now }, $push: { history: { action: "escalated", actorType: "system", description: `SLA overdue escalation for ${complaint.complaintNumber}`, createdAt: now } } },
        { returnDocument: "after" }
      );
      if (claimed) { emitComplaintEscalated({ complaint: claimed }); escalations += 1; }
    }
  }
  return { reminders, escalations };
}

module.exports = { runComplaintSlaSweep };
