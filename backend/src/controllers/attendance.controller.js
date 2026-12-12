const mongoose = require("mongoose");
const AttendanceSession = require("../models/AttendanceSession");
const StudentProfile = require("../models/StudentProfile");
const FacultyProfile = require("../models/FacultyProfile");
const Subject = require("../models/Subject");
const Course = require("../models/Course");
const Semester = require("../models/Semester");
const Enrollment = require("../models/Enrollment");
const TimetableEntry = require("../models/TimetableEntry");
const Department = require("../models/Department");

const STATUSES = new Set(["present", "absent", "late", "excused"]);
const validId = (id) => mongoose.isValidObjectId(id);
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const safePopulate = [
  { path: "faculty", select: "firstName lastName" },
  { path: "subject", select: "code name" },
  { path: "course", select: "code name" },
  { path: "semester", select: "name number" },
  { path: "classSession", select: "dayOfWeek startTime endTime room" },
];

function calculateAttendancePercentage(present, eligible) {
  if (!eligible) return null;
  return Math.round((present / eligible) * 100);
}

function respondError(res, error) {
  if (error?.code === 11000) return res.status(409).json({ success: false, message: "Attendance already exists for this class session and date" });
  if (error?.name === "ValidationError" || error?.name === "CastError") return res.status(400).json({ success: false, message: error.message });
  return res.status(error.status || 500).json({ success: false, message: error.status ? error.message : "Attendance request failed" });
}

function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw fail("date must use YYYY-MM-DD");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw fail("date is invalid");
  return date;
}

function sessionBody(body, allowIdentity = false) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw fail("A JSON object is required");
  const allowed = allowIdentity ? new Set(["subject", "semester", "date", "classSession", "attendance"]) : new Set(["attendance"]);
  if (Object.keys(body).some((key) => !allowed.has(key))) throw fail("Request contains unsupported fields");
  if (!Array.isArray(body.attendance)) throw fail("Attendance must be an array");
  return body;
}

async function getStudentProfile(userId) {
  return StudentProfile.findOne({ user: userId, status: "active" }).select("_id department studentNumber").lean();
}

async function getDepartmentCourseIds(user) {
  const departmentIds = await Department.find({ head: user._id, status: "active" }).distinct("_id");
  return Course.find({ department: { $in: departmentIds }, status: "active" }).distinct("_id");
}

async function scopedSessionFilter(user) {
  const roles = user.roles || [];
  if (roles.includes("admin") || roles.includes("principal")) return {};
  const scopes = [];
  if (roles.includes("student")) {
    const profile = await getStudentProfile(user._id);
    scopes.push(profile ? { "attendance.student": profile._id } : { _id: { $exists: false } });
  }
  if (roles.includes("teacher")) scopes.push({ faculty: user._id });
  if (roles.includes("department_head")) scopes.push({ course: { $in: await getDepartmentCourseIds(user) } });
  return scopes.length ? { $or: scopes } : { _id: { $exists: false } };
}

async function authorizedSubject(user, subjectId, semesterId, { canMark = false } = {}) {
  if (!validId(subjectId) || !validId(semesterId)) throw fail("Subject and semester are required and must be valid identifiers");
  const subject = await Subject.findOne({ _id: subjectId, semester: semesterId, status: "active" }).select("code name course semester faculty").lean();
  if (!subject) throw fail("Active subject was not found", 404);
  const course = await Course.findOne({ _id: subject.course, status: "active" }).select("department").lean();
  const semester = await Semester.findById(subject.semester).select("academicYear startDate endDate").lean();
  if (!course || !semester) throw fail("Subject academic references are unavailable", 409);
  const roles = user.roles || [];
  if (roles.includes("teacher") && !(subject.faculty || []).some((id) => String(id) === String(user._id))) throw fail("You are not assigned to this subject", 403);
  if (roles.includes("student")) throw fail("Students cannot access class rosters or mark attendance", 403);
  if (roles.includes("department_head")) {
    const department = await Department.exists({ _id: course.department, head: user._id, status: "active" });
    if (!department) throw fail("Subject is outside your department", 403);
  }
  if (canMark && roles.includes("teacher")) {
    const profile = await FacultyProfile.exists({ user: user._id, department: course.department, status: "active" });
    if (!profile) throw fail("An active faculty profile in the subject department is required", 403);
  }
  return { subject, course, semester };
}

async function getRoster(subjectId, semesterId) {
  const subject = await Subject.findById(subjectId).select("course").lean();
  const course = subject ? await Course.findById(subject.course).select("department").lean() : null;
  if (!course) return [];
  const enrollments = await Enrollment.find({ course: subject.course, semester: semesterId, status: "enrolled" })
    .populate({ path: "student", match: { status: "active", department: course.department }, select: "studentNumber department user", populate: { path: "user", match: { accountStatus: "active" }, select: "firstName lastName institutionalId" } })
    .lean();
  return enrollments.map((enrollment) => enrollment.student).filter((student) => student?.user).sort((a, b) => a.studentNumber.localeCompare(b.studentNumber));
}

async function validateMarks(marks, roster) {
  if (!Array.isArray(marks) || marks.length !== roster.length || marks.length === 0) throw fail("Submit one attendance status for every enrolled student");
  const rosterIds = new Set(roster.map((student) => String(student._id)));
  const seen = new Set();
  return marks.map((mark) => {
    if (!mark || typeof mark !== "object" || !validId(mark.student) || !rosterIds.has(String(mark.student))) throw fail("Attendance contains a student outside the authorized class", 403);
    if (seen.has(String(mark.student))) throw fail("Duplicate student attendance entries are not allowed");
    seen.add(String(mark.student));
    const status = String(mark.status || "").toLowerCase();
    if (!STATUSES.has(status)) throw fail("Attendance status must be Present, Absent, Late or Excused");
    if (mark.remarks !== undefined && (typeof mark.remarks !== "string" || mark.remarks.length > 300)) throw fail("Remarks must be text of at most 300 characters");
    return { student: mark.student, status, remarks: String(mark.remarks || "").trim() };
  });
}

exports._test = { validateMarks, calculateAttendancePercentage, parseDate, sessionBody };

exports.subjects = async (req, res) => {
  try {
    const roles = req.user.roles || [];
    let filter = { status: "active" };
    if (roles.includes("teacher")) filter.faculty = req.user._id;
    else if (roles.includes("department_head")) {
      const courseIds = await getDepartmentCourseIds(req.user);
      filter.course = { $in: courseIds };
    } else if (!(roles.includes("admin") || roles.includes("principal"))) throw fail("No class subjects are available to this account", 403);
    const subjects = await Subject.find(filter).populate({ path: "course", select: "code name department" }).populate({ path: "semester", select: "name number academicYear" }).sort({ code: 1 }).lean();
    return res.json({ success: true, data: { subjects } });
  } catch (error) { return respondError(res, error); }
};

exports.roster = async (req, res) => {
  try {
    await authorizedSubject(req.user, req.query.subject, req.query.semester, { canMark: true });
    const students = await getRoster(req.query.subject, req.query.semester);
    return res.json({ success: true, data: { students: students.map(({ _id, studentNumber, user }) => ({ _id, studentNumber, institutionalId: user.institutionalId, firstName: user.firstName, lastName: user.lastName })) } });
  } catch (error) { return respondError(res, error); }
};

exports.createSession = async (req, res) => {
  try {
    const body = sessionBody(req.body, true);
    const { subject, course, semester } = await authorizedSubject(req.user, body.subject, body.semester, { canMark: true });
    const date = parseDate(body.date);
    if (date > new Date(new Date().setUTCHours(0, 0, 0, 0))) throw fail("Attendance cannot be recorded for a future date");
    if (date < new Date(new Date(semester.startDate).setUTCHours(0, 0, 0, 0)) || date > new Date(new Date(semester.endDate).setUTCHours(0, 0, 0, 0))) throw fail("Attendance date must fall within the selected semester");
    let classSession = null;
    if (body.classSession) {
      if (!validId(body.classSession)) throw fail("Class session identifier is invalid");
      classSession = await TimetableEntry.findOne({ _id: body.classSession, subject: subject._id, course: course._id, semester: semester._id, status: "active" }).select("dayOfWeek").lean();
      if (!classSession) throw fail("Timetable session is not assigned to this class", 403);
      const weekday = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][date.getUTCDay()];
      if (weekday !== classSession.dayOfWeek) throw fail("Attendance date does not match the selected timetable day");
      classSession = classSession._id;
    }
    const roster = await getRoster(subject._id, semester._id);
    const attendance = await validateMarks(body.attendance, roster);
    const duplicateFilter = classSession
      ? { classSession, date }
      : { subject: subject._id, course: course._id, semester: semester._id, classSession: null, date };
    if (await AttendanceSession.exists(duplicateFilter)) throw fail("Attendance already exists for this class session and date", 409);
    const session = await AttendanceSession.create({
      faculty: req.user._id, department: course.department, subject: subject._id,
      course: course._id, academicYear: semester.academicYear, semester: semester._id,
      classSession, date, attendance, createdBy: req.user._id, updatedBy: req.user._id,
    });
    return res.status(201).json({ success: true, message: "Attendance saved", data: { session: await AttendanceSession.findById(session._id).populate(safePopulate).lean() } });
  } catch (error) { return respondError(res, error); }
};

exports.updateSession = async (req, res) => {
  try {
    if (!validId(req.params.id)) throw fail("Attendance session identifier is invalid");
    const body = sessionBody(req.body);
    const filter = { _id: req.params.id, ...await scopedSessionFilter(req.user) };
    const session = await AttendanceSession.findOne(filter);
    if (!session) throw fail("Attendance session not found", 404);
    const roles = req.user.roles || [];
    if (roles.includes("teacher") && String(session.faculty) !== String(req.user._id)) throw fail("You can only edit attendance sessions you recorded", 403);
    const { subject } = await authorizedSubject(req.user, session.subject, session.semester, { canMark: true });
    const roster = await getRoster(subject._id, session.semester);
    session.attendance = await validateMarks(body.attendance, roster);
    session.updatedBy = req.user._id;
    await session.save();
    return res.json({ success: true, message: "Attendance updated", data: { session: await AttendanceSession.findById(session._id).populate(safePopulate).lean() } });
  } catch (error) { return respondError(res, error); }
};

exports.sessions = async (req, res) => {
  try {
    const roles = req.user.roles || [];
    if (roles.includes("admin") || roles.includes("principal")) throw fail("Use the aggregate attendance overview for institutional monitoring", 403);
    const filter = { ...await scopedSessionFilter(req.user) };
    const studentProfile = roles.includes("student") ? await getStudentProfile(req.user._id) : null;
    for (const key of ["subject", "semester"]) if (req.query[key]) { if (!validId(req.query[key])) throw fail(`${key} filter is invalid`); filter[key] = req.query[key]; }
    if (req.query.from || req.query.to) {
      filter.date = {};
      if (req.query.from) filter.date.$gte = parseDate(req.query.from);
      if (req.query.to) filter.date.$lte = parseDate(req.query.to);
    }
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const [sessions, total] = await Promise.all([AttendanceSession.find(filter).populate(safePopulate).populate({ path: "attendance.student", select: "studentNumber user", populate: { path: "user", select: "firstName lastName institutionalId" } }).sort({ date: -1 }).skip((page - 1) * limit).limit(limit).lean(), AttendanceSession.countDocuments(filter)]);
    const data = sessions.map((session) => {
      if (!roles.includes("student")) return session;
      return { ...session, attendance: session.attendance.filter((mark) => String(mark.student?._id || mark.student) === String(studentProfile?._id)).map(({ student, status }) => ({ student, status })) };
    });
    return res.json({ success: true, data: { sessions: data, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } } });
  } catch (error) { return respondError(res, error); }
};

exports.myAttendance = async (req, res) => {
  try {
    if (!(req.user.roles || []).includes("student")) throw fail("Student attendance access is required", 403);
    const profile = await getStudentProfile(req.user._id);
    if (!profile) return res.json({ success: true, data: { summary: { sessions: 0, present: 0, absent: 0, late: 0, excused: 0, percentage: null, lowAttendance: false }, subjects: [], records: [] } });
    const enrollments = await Enrollment.find({ student: profile._id, status: { $in: ["enrolled", "completed"] } }).select("course semester").lean();
    const courseIds = [...new Set(enrollments.map((item) => String(item.course)))];
    const semesterIds = [...new Set(enrollments.map((item) => String(item.semester)))];
    const filter = { "attendance.student": profile._id };
    if (req.query.subject) { if (!validId(req.query.subject)) throw fail("subject filter is invalid"); filter.subject = req.query.subject; }
    if (req.query.semester) { if (!validId(req.query.semester)) throw fail("semester filter is invalid"); filter.semester = req.query.semester; }
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const subjectFilter = { course: { $in: courseIds }, semester: { $in: semesterIds }, status: "active" };
    if (req.query.subject) subjectFilter._id = req.query.subject;
    if (req.query.semester) subjectFilter.semester = semesterIds.includes(String(req.query.semester)) ? req.query.semester : { $in: [] };
    const [sessions, totalSessions, subjectGroups, availableSubjects] = await Promise.all([
      AttendanceSession.find(filter).populate(safePopulate).sort({ date: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      AttendanceSession.countDocuments(filter),
      AttendanceSession.aggregate([
        { $match: filter }, { $unwind: "$attendance" }, { $match: { "attendance.student": profile._id } },
        { $group: {
          _id: "$subject", semester: { $first: "$semester" }, total: { $sum: { $cond: [{ $ne: ["$attendance.status", "excused"] }, 1, 0] } },
          present: { $sum: { $cond: [{ $in: ["$attendance.status", ["present", "late"]] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ["$attendance.status", "absent"] }, 1, 0] } },
          late: { $sum: { $cond: [{ $eq: ["$attendance.status", "late"] }, 1, 0] } },
          excused: { $sum: { $cond: [{ $eq: ["$attendance.status", "excused"] }, 1, 0] } },
        } },
      ]),
      Subject.find(subjectFilter).select("code name course semester").populate("semester", "name number").sort({ code: 1 }).lean(),
    ]);
    const records = [];
    for (const session of sessions) {
      const mark = session.attendance.find((item) => String(item.student) === String(profile._id));
      if (!mark) continue;
      records.push({ _id: session._id, date: session.date, subject: session.subject, course: session.course, semester: session.semester, status: mark.status, classSession: session.classSession });
    }
    const summaryBySubject = new Map(subjectGroups.map((item) => [String(item._id), item]));
    const subjects = availableSubjects.map((subject) => {
      const item = summaryBySubject.get(String(subject._id)) || { total: 0, present: 0, absent: 0, late: 0, excused: 0 };
      return { subject, semester: subject.semester, total: item.total, present: item.present, absent: item.absent, late: item.late, excused: item.excused, percentage: calculateAttendancePercentage(item.present, item.total), lowAttendance: item.total > 0 && item.present / item.total < 0.75 };
    });
    const summary = subjectGroups.reduce((total, item) => ({ sessions: total.sessions + item.total + item.excused, present: total.present + item.present, absent: total.absent + item.absent, late: total.late + item.late, excused: total.excused + item.excused }), { sessions: 0, present: 0, absent: 0, late: 0, excused: 0 });
    summary.percentage = calculateAttendancePercentage(summary.present, summary.sessions - summary.excused);
    summary.lowAttendance = summary.percentage !== null && summary.percentage < 75;
    return res.json({ success: true, data: { summary, subjects, records, pagination: { total: totalSessions, page, limit, totalPages: Math.ceil(totalSessions / limit) } } });
  } catch (error) { return respondError(res, error); }
};

exports.overview = async (req, res) => {
  try {
    const roles = req.user.roles || [];
    const filter = await scopedSessionFilter(req.user);
    const pipeline = [
      { $match: filter }, { $unwind: "$attendance" },
      ...((roles.includes("student")) ? [{ $match: { "attendance.student": (await getStudentProfile(req.user._id))?._id } }] : []),
      { $group: { _id: { subject: "$subject", student: "$attendance.student" }, total: { $sum: { $cond: [{ $ne: ["$attendance.status", "excused"] }, 1, 0] } }, present: { $sum: { $cond: [{ $in: ["$attendance.status", ["present", "late"]] }, 1, 0] } }, absent: { $sum: { $cond: [{ $eq: ["$attendance.status", "absent"] }, 1, 0] } }, late: { $sum: { $cond: [{ $eq: ["$attendance.status", "late"] }, 1, 0] } }, excused: { $sum: { $cond: [{ $eq: ["$attendance.status", "excused"] }, 1, 0] } } } },
    ];
    const [groups, sessionCount] = await Promise.all([AttendanceSession.aggregate(pipeline), AttendanceSession.countDocuments(filter)]);
    const total = groups.reduce((sum, group) => sum + group.total, 0);
    const present = groups.reduce((sum, group) => sum + group.present, 0);
    const absent = groups.reduce((sum, group) => sum + group.absent, 0);
    const low = groups.filter((group) => group.total > 0 && group.present / group.total < 0.75);
    const result = { sessions: sessionCount, studentSubjects: groups.length, totalMarks: total, present, absent, late: groups.reduce((sum, group) => sum + group.late, 0), excused: groups.reduce((sum, group) => sum + group.excused, 0), percentage: total ? Math.round((present / total) * 100) : null, lowAttendanceCount: low.length };
    if (roles.includes("department_head") || roles.includes("teacher")) {
      const ids = [...new Set(low.map((group) => String(group._id.student)))];
      const subjectIds = [...new Set(low.map((group) => String(group._id.subject)))];
      const [profiles, subjectDocs] = await Promise.all([
        StudentProfile.find({ _id: { $in: ids } }).select("studentNumber user department").populate("user", "firstName lastName institutionalId").lean(),
        Subject.find({ _id: { $in: subjectIds } }).select("code name").lean(),
      ]);
      const byId = new Map(profiles.map((profile) => [String(profile._id), profile]));
      const bySubject = new Map(subjectDocs.map((subject) => [String(subject._id), subject]));
      result.lowAttendanceStudents = low.map((group) => {
        const profile = byId.get(String(group._id.student));
        return profile ? { studentNumber: profile.studentNumber, institutionalId: profile.user?.institutionalId, firstName: profile.user?.firstName, lastName: profile.user?.lastName, department: profile.department, subject: bySubject.get(String(group._id.subject)), percentage: Math.round((group.present / group.total) * 100) } : null;
      }).filter(Boolean);
    }
    return res.json({ success: true, data: result });
  } catch (error) { return respondError(res, error); }
};
