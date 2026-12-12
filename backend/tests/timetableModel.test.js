const test = require("node:test");
const assert = require("node:assert/strict");
const TimetableEntry = require("../src/models/TimetableEntry");
const { ALL_PERMISSIONS, ROLE_PERMISSIONS, PERMISSIONS } = require("../src/config/permissions");

const id = "507f1f77bcf86cd799439011";
const validEntry = () => new TimetableEntry({ subject: id, course: id, semester: id, dayOfWeek: "monday", startTime: "09:00", endTime: "10:00", room: "A-101", createdBy: id });

test("timetable model validates time ordering and day values", async () => {
  const invalidRange = validEntry(); invalidRange.endTime = "09:00";
  await assert.rejects(invalidRange.validate(), /End time must be after start time/);
  const invalidDay = validEntry(); invalidDay.dayOfWeek = "holiday";
  await assert.rejects(invalidDay.validate(), /dayOfWeek/);
  await assert.doesNotReject(validEntry().validate());
});

test("timetable model requires academic references and indexes list scopes", async () => {
  await assert.rejects(new TimetableEntry({ dayOfWeek: "monday" }).validate(), /subject/);
  const indexed = TimetableEntry.schema.indexes().map(([keys]) => Object.keys(keys).join(","));
  assert.ok(indexed.includes("semester,course,dayOfWeek,status"));
  assert.ok(indexed.includes("dayOfWeek,room,startTime,status"));
});

test("timetable permissions are registered and limited to intended roles", () => {
  assert.ok(ALL_PERMISSIONS.includes(PERMISSIONS.TIMETABLE_READ));
  assert.ok(ALL_PERMISSIONS.includes(PERMISSIONS.TIMETABLE_MANAGE));
  assert.deepEqual(ROLE_PERMISSIONS.admin, ["*"]);
  for (const role of ["principal", "department_head", "teacher", "student"]) assert.ok(ROLE_PERMISSIONS[role].includes(PERMISSIONS.TIMETABLE_READ));
  assert.ok(ROLE_PERMISSIONS.department_head.includes(PERMISSIONS.TIMETABLE_MANAGE));
  assert.ok(!ROLE_PERMISSIONS.teacher.includes(PERMISSIONS.TIMETABLE_MANAGE));
  assert.ok(!ROLE_PERMISSIONS.student.includes(PERMISSIONS.TIMETABLE_MANAGE));
});
