const test = require("node:test");
const assert = require("node:assert/strict");

const events = [];
const socketConfig = require("../src/config/socket");
socketConfig.getIO = () => ({
  to: (room) => ({
    room,
    excluded: [],
    except(excludedRoom) { this.excluded.push(excludedRoom); return this; },
    emit(event, payload) { events.push({ room: this.room, excluded: [...this.excluded], event, payload }); },
  }),
});
const { emitComplaintStatusChanged, emitComplaintAssigned, emitComplaintEscalated } = require("../src/services/realtime.service");

const id = value => ({ toString: () => value });

test("complaint status events target participants once and exclude them from role broadcasts", () => {
  events.length = 0;
  emitComplaintStatusChanged({ complaint: { _id: id("case1"), complaintNumber: "FL-1", title: "Case", category: "academic", status: "resolved", submittedBy: id("student1"), assignedTo: id("staff1") }, performedBy: id("staff1") });
  const participantEvents = events.filter(event => event.room.startsWith("user:"));
  assert.equal(participantEvents.length, 2);
  const roleEvents = events.filter(event => event.room.startsWith("role:"));
  assert.ok(roleEvents.every(event => event.excluded.includes("user:student1") && event.excluded.includes("user:staff1")));
  assert.ok(events.every(event => event.payload.eventId));
});

test("assignment event has a shared deduplication ID for submitter and assignee", () => {
  events.length = 0;
  emitComplaintAssigned({ complaint: { _id: id("case2"), complaintNumber: "FL-2", title: "Case", category: "academic", status: "assigned", submittedBy: id("student1") }, assignedTo: id("staff1"), performedBy: id("admin1") });
  const participantEvents = events.filter(event => event.event === "complaint:assigned");
  assert.equal(participantEvents.length, 2);
  assert.equal(new Set(participantEvents.map(event => event.payload.eventId)).size, 1);
});

test("standard complaint events reach only the associated department room", () => {
  events.length = 0;
  const department = id("deptA");
  emitComplaintStatusChanged({ complaint: { _id: id("case3"), complaintNumber: "FL-3", title: "Case", category: "academic", department, status: "in_progress", submittedBy: id("student3"), assignedTo: id("staff3") }, performedBy: id("staff3") });
  const departmentEvent = events.find(event => event.room === "department:deptA");
  assert.ok(departmentEvent);
  assert.equal(departmentEvent.event, "complaint:status_changed");
  assert.ok(departmentEvent.excluded.includes("user:student3"));
  assert.ok(departmentEvent.excluded.includes("user:staff3"));
});

test("confidential complaints are never broadcast to department rooms", () => {
  events.length = 0;
  const complaint = { _id: id("case4"), complaintNumber: "FL-4", title: "Sensitive case", category: "ragging", workflow: "anti_ragging", department: id("deptA"), status: "in_progress", submittedBy: id("student4") };
  emitComplaintStatusChanged({ complaint, performedBy: id("council") });
  emitComplaintEscalated({ complaint });
  assert.equal(events.some(event => event.room.startsWith("department:")), false);
});
