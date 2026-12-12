const test = require("node:test");
const assert = require("node:assert/strict");
const socketConfig = require("../src/config/socket");
const User = require("../src/models/User");
const Department = require("../src/models/Department");
const Role = require("../src/models/Role");

const deliveries = [];
socketConfig.getIO = () => ({ to: (room) => ({ emit: (event, payload) => deliveries.push({ room, event, payload }) }) });
const { emitEventNotification, emitAnnouncementNotification } = require("../src/services/eventNotification.service");
const query = (value) => ({ select() { return this; }, lean: async () => value });

test("event notifications deduplicate recipients and preserve record and notification IDs", async () => {
  deliveries.length = 0;
  const original = { findById: Department.findById, find: User.find, rolesFind: Role.find, canonical: Role.findCanonicalAdmin };
  Department.findById = () => query({ head: "head-1" });
  User.find = () => query([{ _id: "creator-1" }, { _id: "head-1" }, { _id: "creator-1" }]);
  try {
    await emitEventNotification({ _id: "event-1", title: "Published", status: "published", createdBy: "creator-1", coordinator: "head-1", department: "dept-1" }, "approved");
    assert.deepEqual(deliveries.map((item) => item.room).sort(), ["user:creator-1", "user:head-1"]);
    assert.ok(deliveries.every((item) => item.event === "event:approved"));
    assert.deepEqual(deliveries.map((item) => item.payload.eventId), ["event-1", "event-1"]);
    assert.equal(new Set(deliveries.map((item) => item.payload.notificationId)).size, 1);
  } finally {
    Department.findById = original.findById; User.find = original.find; Role.find = original.rolesFind; Role.findCanonicalAdmin = original.canonical;
  }
});

test("announcement notifications target matching role and department users once", async () => {
  deliveries.length = 0;
  const original = { findById: Department.findById, find: User.find, rolesFind: Role.find };
  Department.findById = () => query({ head: "head-2" });
  Role.find = () => query([{ name: "student" }]);
  let capturedFilter;
  User.find = (filter) => { capturedFilter = filter; return query([{ _id: "student-1" }, { _id: "head-2" }, { _id: "student-1" }]); };
  try {
    await emitAnnouncementNotification({ _id: "notice-1", title: "Targeted", audienceRoles: ["student"], department: "dept-2" }, "published");
    assert.deepEqual(capturedFilter.roles, { $in: ["student"] });
    assert.deepEqual(deliveries.map((item) => item.room).sort(), ["user:head-2", "user:student-1"]);
    assert.ok(deliveries.every((item) => item.event === "announcement:published"));
    assert.deepEqual(deliveries.map((item) => item.payload.announcementId), ["notice-1", "notice-1"]);
    assert.equal(new Set(deliveries.map((item) => item.payload.notificationId)).size, 1);
  } finally { Department.findById = original.findById; User.find = original.find; Role.find = original.rolesFind; }
});
