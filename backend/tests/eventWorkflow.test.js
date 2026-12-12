const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const { ROLE_PERMISSIONS, PERMISSIONS } = require("../src/config/permissions");

const controllerPath = path.resolve(__dirname, "../src/controllers/event.controller.js");
let eventRecord;
const FakeEvent = {
  findById: async () => eventRecord,
  deleteOne: async () => ({ deletedCount: 1 }),
  findOneAndUpdate: async (filter, update) => {
    if (!eventRecord || String(eventRecord._id) !== String(filter._id)) return null;
    const accepted = filter.status?.$in
      ? filter.status.$in.includes(eventRecord.status)
      : eventRecord.status === filter.status;
    if (!accepted) return null;
    Object.assign(eventRecord, update.$set);
    return eventRecord;
  },
};
const FakeUser = {};
const FakeDepartment = {};
let roleRecords = [];
const FakeRole = {
  find: ({ name, isActive }) => ({ select: async () => roleRecords.filter(role => name.$in.includes(role.name) && role.isActive === isActive) }),
  findCanonicalAdmin: async () => roleRecords.find(role => role.name === "admin" && role.isSystem && role.isActive && JSON.stringify(role.permissions) === JSON.stringify(["*"])) || null,
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent?.filename === controllerPath && request === "../models/Event") return FakeEvent;
  if (parent?.filename === controllerPath && request === "../models/User") return FakeUser;
  if (parent?.filename === controllerPath && request === "../models/Department") return FakeDepartment;
  if (parent?.filename === controllerPath && request === "../models/Role") return FakeRole;
  return originalLoad.call(this, request, parent, isMain);
};
const { rejectEvent, submitEventForApproval, approveEvent, deleteEvent } = require("../src/controllers/event.controller");
Module._load = originalLoad;

const eventId = "0123456789abcdef01234567";
const principalId = "1123456789abcdef01234567";
const otherUserId = "2123456789abcdef01234567";
const response = () => ({
  statusCode: 200,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});
const invoke = async (handler, body = {}, user = { _id: principalId, roles: ["principal"] }) => {
  const res = response();
  await handler({ params: { id: eventId }, body, user }, res);
  return res;
};

test("pending events can be rejected with an attributable reason and resubmitted", async () => {
  eventRecord = {
    _id: eventId,
    createdBy: principalId,
    status: "pending_approval",
    save: async function () { this.saved = true; },
  };
  let res = await invoke(rejectEvent, { reason: "Please revise the venue details" });
  assert.equal(res.statusCode, 200);
  assert.equal(eventRecord.status, "rejected");
  assert.equal(eventRecord.rejectionReason, "Please revise the venue details");
  assert.equal(eventRecord.rejectedBy, principalId);
  assert.ok(eventRecord.rejectedAt instanceof Date);

  res = await invoke(submitEventForApproval);
  assert.equal(res.statusCode, 200);
  assert.equal(eventRecord.status, "pending_approval");
  assert.equal(eventRecord.rejectionReason, "");
  assert.equal(eventRecord.rejectedBy, null);
});

test("only pending events can be rejected and rejection reason is required", async () => {
  eventRecord = { _id: eventId, status: "draft", save: async function () { this.saved = true; } };
  let res = await invoke(rejectEvent, { reason: "valid rejection reason" });
  assert.equal(res.statusCode, 400);
  assert.equal(eventRecord.status, "draft");
  eventRecord.status = "pending_approval";
  res = await invoke(rejectEvent, { reason: "no" });
  assert.equal(res.statusCode, 400);
  assert.equal(eventRecord.status, "pending_approval");
});

test("event creator can submit own draft; others need active event-update permission", async () => {
  roleRecords = [];
  eventRecord = { _id: eventId, createdBy: principalId, status: "draft", save: async function () { this.saved = true; } };
  let res = await invoke(submitEventForApproval, {}, { _id: principalId, roles: ["teacher"] });
  assert.equal(res.statusCode, 200);
  assert.equal(eventRecord.status, "pending_approval");

  eventRecord = { _id: eventId, createdBy: otherUserId, status: "draft", save: async function () { this.saved = true; } };
  res = await invoke(submitEventForApproval, {}, { _id: principalId, roles: ["teacher"] });
  assert.equal(res.statusCode, 403);
  assert.equal(eventRecord.status, "draft");

  roleRecords = [{ name: "event_manager", isActive: true, permissions: ["events:update"] }];
  res = await invoke(submitEventForApproval, {}, { _id: principalId, roles: ["event_manager"] });
  assert.equal(res.statusCode, 200);
  assert.equal(eventRecord.status, "pending_approval");
});

test("Principal can publish pending events while Event Coordinator cannot approve", async () => {
  assert.ok(ROLE_PERMISSIONS.principal.includes(PERMISSIONS.EVENTS_APPROVE));
  assert.ok(ROLE_PERMISSIONS.event_coordinator.includes(PERMISSIONS.EVENTS_CREATE));
  assert.ok(ROLE_PERMISSIONS.event_coordinator.includes(PERMISSIONS.EVENTS_UPDATE));
  assert.ok(ROLE_PERMISSIONS.event_coordinator.includes(PERMISSIONS.EVENTS_DELETE));
  assert.equal(ROLE_PERMISSIONS.event_coordinator.includes(PERMISSIONS.EVENTS_APPROVE), false);
  assert.deepEqual(ROLE_PERMISSIONS.admin, ["*"]);

  eventRecord = {
    _id: eventId,
    createdBy: principalId,
    status: "pending_approval",
    save: async function () { this.saved = true; },
  };
  const res = await invoke(approveEvent);
  assert.equal(res.statusCode, 200);
  assert.equal(eventRecord.status, "published");
  assert.equal(eventRecord.approvedBy, principalId);
  assert.ok(eventRecord.approvedAt instanceof Date);
});

test("Event Coordinator can delete only their own unapproved event", async () => {
  roleRecords = [];
  eventRecord = {
    _id: eventId,
    createdBy: principalId,
    status: "draft",
    deleteOne: async function () { this.deleted = true; },
  };

  let res = await invoke(deleteEvent, {}, { _id: otherUserId, roles: ["event_coordinator"] });
  assert.equal(res.statusCode, 403);
  assert.equal(eventRecord.deleted, undefined);

  res = await invoke(deleteEvent, {}, { _id: principalId, roles: ["event_coordinator"] });
  assert.equal(res.statusCode, 200);
  assert.equal(eventRecord.deleted, true);

  eventRecord.status = "published";
  eventRecord.deleted = false;
  res = await invoke(deleteEvent, {}, { _id: principalId, roles: ["event_coordinator"] });
  assert.equal(res.statusCode, 409);
  assert.equal(eventRecord.deleted, false);
});
