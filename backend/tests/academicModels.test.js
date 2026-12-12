const test = require("node:test");
const assert = require("node:assert/strict");
const AcademicYear = require("../src/models/AcademicYear");
const Semester = require("../src/models/Semester");
const Course = require("../src/models/Course");
const Subject = require("../src/models/Subject");
const StudentProfile = require("../src/models/StudentProfile");
const Enrollment = require("../src/models/Enrollment");
const { definitions, pickFields } = require("../src/services/academicCatalog.service");

test("academic year and semester reject invalid date ranges", async () => {
  const year = new AcademicYear({ name: "2025–2026", startDate: "2026-06-01", endDate: "2026-05-31", createdBy: "507f1f77bcf86cd799439011" });
  await assert.rejects(year.validate(), /End date must be after start date/);
  const semester = new Semester({ name: "Semester One", number: 1, academicYear: "507f1f77bcf86cd799439011", startDate: "2026-09-01", endDate: "2026-08-31" });
  await assert.rejects(semester.validate(), /End date must be after start date/);
});

test("academic course and enrollment schemas enforce required relationships", async () => {
  await assert.rejects(new Course({ code: "CS1", name: "Computing", department: "507f1f77bcf86cd799439011", durationYears: 0, createdBy: "507f1f77bcf86cd799439011" }).validate(), /durationYears/);
  await assert.rejects(new Enrollment({ course: "507f1f77bcf86cd799439011", academicYear: "507f1f77bcf86cd799439011", semester: "507f1f77bcf86cd799439011", createdBy: "507f1f77bcf86cd799439011" }).validate(), /student/);
  await assert.rejects(new StudentProfile({ studentNumber: "S1", department: "507f1f77bcf86cd799439011", admissionDate: new Date() }).validate(), /user/);
});

test("academic catalog uses unique keys to prevent duplicate records", () => {
  const unique = (Model) => Model.schema.indexes().some(([keys, options]) => options.unique && Object.keys(keys).length > 0);
  assert.equal(unique(AcademicYear), true);
  assert.equal(unique(Semester), true);
  assert.equal(unique(Course), true);
  assert.equal(unique(Subject), true);
  assert.equal(unique(StudentProfile), true);
  assert.equal(unique(Enrollment), true);
});

test("academic catalog request fields are allowlisted", () => {
  assert.deepEqual(pickFields("courses", { code: "CS101", name: "Computer Science" }, { create: true }), { code: "CS101", name: "Computer Science" });
  assert.throws(() => pickFields("courses", { code: "CS101", isAdmin: true }, { create: true }), /unsupported fields/i);
  assert.throws(() => pickFields("unknown", { name: "x" }, { create: true }), /unknown academic resource/i);
  assert.equal(definitions.enrollments.model, Enrollment);
});
