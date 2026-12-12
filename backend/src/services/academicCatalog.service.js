const mongoose = require("mongoose");
const User = require("../models/User");
const Course = require("../models/Course");
const Semester = require("../models/Semester");
const Department = require("../models/Department");
const StudentProfile = require("../models/StudentProfile");

const definitions = {
  "academic-years": {
    model: require("../models/AcademicYear"),
    fields: ["name", "startDate", "endDate", "status", "isCurrent"],
    search: ["name"], filters: ["status", "isCurrent"], sort: ["name", "startDate", "createdAt"],
    populate: [], defaultSort: { startDate: -1 },
  },
  semesters: {
    model: require("../models/Semester"),
    fields: ["name", "number", "academicYear", "startDate", "endDate", "status"],
    search: ["name"], filters: ["academicYear", "status", "number"], sort: ["name", "number", "startDate", "createdAt"],
    populate: [{ path: "academicYear", select: "name startDate endDate status" }], defaultSort: { number: 1 },
  },
  courses: {
    model: Course,
    fields: ["code", "name", "description", "department", "durationYears", "level", "status"],
    search: ["code", "name"], filters: ["department", "status", "level"], sort: ["code", "name", "createdAt"],
    populate: [{ path: "department", select: "name code" }], defaultSort: { code: 1 },
  },
  subjects: {
    model: require("../models/Subject"),
    fields: ["code", "name", "course", "semester", "credits", "faculty", "status"],
    search: ["code", "name"], filters: ["course", "semester", "status"], sort: ["code", "name", "createdAt"],
    populate: [
      { path: "course", select: "code name department", populate: { path: "department", select: "name code" } },
      { path: "semester", select: "name number academicYear" },
      { path: "faculty", select: "firstName lastName email roles department" },
    ], defaultSort: { code: 1 },
  },
  "student-profiles": {
    model: StudentProfile,
    fields: ["user", "studentNumber", "department", "dateOfBirth", "admissionDate", "guardianName", "guardianEmail", "guardianPhone", "address", "status"],
    search: ["studentNumber"], filters: ["department", "status"], sort: ["studentNumber", "createdAt"],
    populate: [
      { path: "user", select: "firstName lastName email institutionalId accountStatus" },
      { path: "department", select: "name code" },
    ], defaultSort: { studentNumber: 1 },
  },
  "faculty-profiles": {
    model: require("../models/FacultyProfile"),
    fields: ["user", "employeeNumber", "department", "designation", "joinedAt", "status"],
    search: ["employeeNumber", "designation"], filters: ["department", "status"], sort: ["employeeNumber", "createdAt"],
    populate: [
      { path: "user", select: "firstName lastName email institutionalId accountStatus" },
      { path: "department", select: "name code" },
    ], defaultSort: { employeeNumber: 1 },
  },
  enrollments: {
    model: require("../models/Enrollment"),
    fields: ["student", "course", "academicYear", "semester", "enrolledAt", "status"],
    search: [], filters: ["course", "academicYear", "semester", "status"], sort: ["enrolledAt", "createdAt"],
    populate: [
      { path: "student", select: "studentNumber user department status", populate: [
        { path: "user", select: "firstName lastName email" }, { path: "department", select: "name code" },
      ] },
      { path: "course", select: "code name department" },
      { path: "academicYear", select: "name" },
      { path: "semester", select: "name number" },
    ], defaultSort: { enrolledAt: -1 },
  },
};

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const validId = (id) => mongoose.isValidObjectId(id);

function pickFields(resource, body, { create = false } = {}) {
  const definition = definitions[resource];
  if (!definition) throw fail("Unknown academic resource", 404);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw fail("A JSON object is required");
  const keys = Object.keys(body);
  const allowed = definition.fields.filter((field) => !(resource.endsWith("-profiles") && field === "user" && !create));
  if (keys.some((key) => !allowed.includes(key))) throw fail("Request contains unsupported fields");
  if (keys.length === 0) throw fail("At least one field is required");
  return Object.fromEntries(keys.map((key) => [key, body[key]]));
}

async function validateReferences(resource, data) {
  const ensureExists = async (Model, id, label) => {
    if (!validId(id)) throw fail(`${label} is invalid`);
    if (!(await Model.exists({ _id: id }))) throw fail(`${label} was not found`, 404);
  };

  if (data.department !== undefined && data.department !== null) {
    await ensureExists(Department, data.department, "Department");
    if (!(await Department.exists({ _id: data.department, status: "active" }))) throw fail("Department must be active");
  }
  if (data.academicYear !== undefined) await ensureExists(definitions["academic-years"].model, data.academicYear, "Academic year");
  if (data.semester !== undefined) await ensureExists(Semester, data.semester, "Semester");
  if (data.course !== undefined) await ensureExists(Course, data.course, "Course");

  if (resource === "semesters" && data.academicYear && data.startDate && data.endDate) {
    const year = await definitions["academic-years"].model.findById(data.academicYear).select("startDate endDate").lean();
    if (new Date(data.startDate) < year.startDate || new Date(data.endDate) > year.endDate) throw fail("Semester dates must fall within the academic year");
  }

  if (resource === "student-profiles" && data.user !== undefined) {
    if (!validId(data.user)) throw fail("Student user is invalid");
    const student = await User.findOne({ _id: data.user, roles: "student", accountStatus: "active" }).select("department").lean();
    if (!student) throw fail("An active student account is required");
    if (student.department && data.department && String(student.department) !== String(data.department)) throw fail("Student profile and account must use the same department");
  }
  if (resource === "faculty-profiles" && data.user !== undefined) {
    if (!validId(data.user)) throw fail("Faculty user is invalid");
    const teacher = await User.findOne({ _id: data.user, roles: "teacher", accountStatus: "active" }).select("department").lean();
    if (!teacher) throw fail("An active teacher account is required");
    if (teacher.department && data.department && String(teacher.department) !== String(data.department)) throw fail("Faculty profile and account must use the same department");
  }
  if (resource === "subjects") {
    const [course, semester] = await Promise.all([
      data.course ? Course.findById(data.course).select("department status").lean() : null,
      data.semester ? Semester.findById(data.semester).select("academicYear status").lean() : null,
    ]);
    if (course && course.status !== "active") throw fail("Subjects can only be assigned to active courses");
    if (data.faculty !== undefined) {
      if (!Array.isArray(data.faculty) || data.faculty.some((id) => !validId(id))) throw fail("Faculty must be an array of valid user IDs");
      const assigned = [...new Set(data.faculty.map(String))];
      const activeTeachers = await User.find({ _id: { $in: assigned }, roles: "teacher", accountStatus: "active" }).select("_id department").lean();
      if (activeTeachers.length !== assigned.length) throw fail("Every assigned faculty member must be an active teacher");
      if (course && activeTeachers.some((teacher) => String(teacher.department || "") !== String(course.department))) throw fail("Faculty and course must belong to the same department");
    }
  }
  if (resource === "enrollments") {
    const enrollment = data;
    if (enrollment.student !== undefined) {
      if (!validId(enrollment.student)) throw fail("Student profile is invalid");
      if (!(await StudentProfile.exists({ _id: enrollment.student, status: "active" }))) throw fail("An active student profile is required");
    }
    if (enrollment.semester && enrollment.academicYear) {
      const semester = await Semester.findById(enrollment.semester).select("academicYear").lean();
      if (String(semester.academicYear) !== String(enrollment.academicYear)) throw fail("Semester must belong to the selected academic year");
    }
    if (enrollment.student && enrollment.course) {
      const [student, course] = await Promise.all([
        StudentProfile.findById(enrollment.student).select("department").lean(),
        Course.findById(enrollment.course).select("department status").lean(),
      ]);
      if (student && course && String(student.department) !== String(course.department)) throw fail("Student and course must belong to the same department");
      if (course && course.status !== "active") throw fail("Students can only enroll in active courses");
    }
  }
}

async function buildScopeFilter(resource, user) {
  if (!(user?.roles || []).includes("department_head")) return {};
  const departments = await Department.find({ head: user._id }).distinct("_id");
  if (resource === "courses" || resource === "student-profiles" || resource === "faculty-profiles") return { department: { $in: departments } };
  if (resource === "subjects") {
    const courses = await Course.find({ department: { $in: departments } }).distinct("_id");
    return { course: { $in: courses } };
  }
  if (resource === "enrollments") {
    const students = await StudentProfile.find({ department: { $in: departments } }).distinct("_id");
    return { student: { $in: students } };
  }
  return {};
}

module.exports = { definitions, fail, validId, pickFields, validateReferences, buildScopeFilter };
