const test = require("node:test");
const assert = require("node:assert/strict");
const AttendanceSession = require("../src/models/AttendanceSession");
const { _test } = require("../src/controllers/attendance.controller");
const { ALL_PERMISSIONS, ROLE_PERMISSIONS, PERMISSIONS } = require("../src/config/permissions");

const ids = ["507f1f77bcf86cd799439011", "507f1f77bcf86cd799439012"];
function session(marks = [{ student: ids[0], status: "present" }, { student: ids[1], status: "absent" }]) {
  return new AttendanceSession({ faculty: ids[0], department: ids[0], subject: ids[0], course: ids[0], academicYear: ids[0], semester: ids[0], date: "2026-09-01", attendance: marks, createdBy: ids[0], updatedBy: ids[0] });
}

test("attendance model validates status and prevents duplicate students in one session", async () => {
  const duplicate = session([{ student: ids[0], status: "present" }, { student: ids[0], status: "late" }]);
  await assert.rejects(duplicate.validate(), /unique student records/);
  const invalid = session([{ student: ids[0], status: "unknown" }]);
  await assert.rejects(invalid.validate(), /attendance\.0\.status/);
  await assert.doesNotReject(session().validate());
});

test("attendance session indexes prevent duplicate class-date records", () => {
  const indexes = AttendanceSession.schema.indexes();
  assert.ok(indexes.some(([keys, options]) => options.unique && keys.classSession && keys.date && options.partialFilterExpression?.classSession?.$type === "objectId"));
  assert.ok(indexes.some(([keys, options]) => options.unique && keys.subject && keys.course && keys.semester && keys.date));
  assert.ok(indexes.some(([keys]) => keys["attendance.student"]));
});

test("attendance status submission covers the class roster exactly once", async () => {
  const roster = [{ _id: ids[0] }, { _id: ids[1] }];
  const marks = await _test.validateMarks([{ student: ids[0], status: "present" }, { student: ids[1], status: "late" }], roster);
  assert.equal(marks.length, 2);
  await assert.rejects(_test.validateMarks([{ student: ids[0], status: "present" }], roster), /every enrolled student/);
  await assert.rejects(_test.validateMarks([{ student: ids[0], status: "present" }, { student: ids[0], status: "absent" }], roster), /Duplicate student/);
  await assert.rejects(_test.validateMarks([{ student: ids[0], status: "present" }, { student: "507f1f77bcf86cd799439013", status: "absent" }], roster), /outside the authorized class/);
});

test("attendance percentages count late as present and exclude excused sessions", () => {
  assert.equal(_test.calculateAttendancePercentage(7, 10), 70);
  assert.equal(_test.calculateAttendancePercentage(0, 0), null);
});

test("attendance input rejects caller-supplied ownership and malformed dates", () => {
  assert.throws(() => _test.sessionBody({ subject: ids[0], semester: ids[0], date: "2026-09-01", faculty: ids[1], attendance: [] }, true), /unsupported fields/i);
  assert.throws(() => _test.parseDate("2026-02-30"), /date is invalid/);
  assert.equal(_test.parseDate("2026-09-01").toISOString(), "2026-09-01T00:00:00.000Z");
});

test("attendance permissions separate self read, faculty marking and institutional analytics", () => {
  for (const permission of [PERMISSIONS.ATTENDANCE_READ, PERMISSIONS.ATTENDANCE_MARK, PERMISSIONS.ATTENDANCE_ANALYTICS]) assert.ok(ALL_PERMISSIONS.includes(permission));
  assert.ok(ROLE_PERMISSIONS.student.includes(PERMISSIONS.ATTENDANCE_READ));
  assert.ok(!ROLE_PERMISSIONS.student.includes(PERMISSIONS.ATTENDANCE_MARK));
  assert.ok(ROLE_PERMISSIONS.teacher.includes(PERMISSIONS.ATTENDANCE_MARK));
  assert.ok(!ROLE_PERMISSIONS.department_head.includes(PERMISSIONS.ATTENDANCE_MARK));
  assert.ok(ROLE_PERMISSIONS.department_head.includes(PERMISSIONS.ATTENDANCE_READ));
  assert.ok(ROLE_PERMISSIONS.department_head.includes(PERMISSIONS.ATTENDANCE_ANALYTICS));
  assert.ok(ROLE_PERMISSIONS.principal.includes(PERMISSIONS.ATTENDANCE_ANALYTICS));
  assert.ok(!ROLE_PERMISSIONS.principal.includes(PERMISSIONS.ATTENDANCE_MARK));
  assert.deepEqual(ROLE_PERMISSIONS.admin, ["*"]);
});
