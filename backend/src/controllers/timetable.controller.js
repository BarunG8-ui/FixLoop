const mongoose = require("mongoose");
const TimetableEntry = require("../models/TimetableEntry");
const Subject = require("../models/Subject");
const Course = require("../models/Course");
const Semester = require("../models/Semester");
const Enrollment = require("../models/Enrollment");
const StudentProfile = require("../models/StudentProfile");
const Department = require("../models/Department");
const { escapeRegex } = require("../utils/validation");

const DAYS = new Set(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]);
const FIELDS = new Set(["subject", "course", "semester", "dayOfWeek", "startTime", "endTime", "room", "status"]);
const minute = (value) => { const [h, m] = value.split(":").map(Number); return h * 60 + m; };
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const validId = (id) => mongoose.isValidObjectId(id);
const populate = [
  { path: "subject", select: "code name faculty" , populate: { path: "faculty", select: "firstName lastName" } },
  { path: "course", select: "code name department", populate: { path: "department", select: "name code" } },
  { path: "semester", select: "name number academicYear", populate: { path: "academicYear", select: "name" } },
];

function sendError(res, error) {
  if (error?.code === 11000) return res.status(409).json({ success: false, message: "A timetable entry conflicts with an existing record" });
  if (error?.name === "ValidationError" || error?.name === "CastError") return res.status(400).json({ success: false, message: error.message });
  return res.status(error.status || 500).json({ success: false, message: error.status ? error.message : "Timetable request failed" });
}

function parseBody(body, creating = false) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw fail("A JSON object is required");
  if (Object.keys(body).some((key) => !FIELDS.has(key))) throw fail("Request contains unsupported fields");
  if (!Object.keys(body).length) throw fail("At least one field is required");
  const data = { ...body };
  for (const key of ["subject", "course", "semester"]) if (data[key] !== undefined && !validId(data[key])) throw fail(`${key} must be a valid identifier`);
  if (data.dayOfWeek !== undefined) {
    data.dayOfWeek = String(data.dayOfWeek).toLowerCase();
    if (!DAYS.has(data.dayOfWeek)) throw fail("dayOfWeek is invalid");
  }
  for (const key of ["startTime", "endTime"]) if (data[key] !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(data[key])) throw fail(`${key} must use HH:mm`);
  if (data.status !== undefined && !["active", "inactive"].includes(data.status)) throw fail("status is invalid");
  if (creating && ["subject", "course", "semester", "dayOfWeek", "startTime", "endTime", "room"].some((key) => data[key] === undefined || data[key] === "")) throw fail("Subject, course, semester, day, start/end time and room are required");
  return data;
}

async function scopedFilter(user) {
  const roles = user.roles || [];
  const scopes = [];
  if (roles.includes("student")) {
    const profile = await StudentProfile.findOne({ user: user._id }).select("_id").lean();
    const enrollments = profile ? await Enrollment.find({ student: profile._id, status: "enrolled" }).select("course semester").lean() : [];
    scopes.push(enrollments.length ? { $or: enrollments.map(({ course, semester }) => ({ course, semester })) } : { _id: { $exists: false } });
  }
  if (roles.includes("teacher")) {
    const subjects = await Subject.find({ faculty: user._id, status: "active" }).distinct("_id");
    scopes.push({ subject: { $in: subjects } });
  }
  if (roles.includes("department_head")) {
    const departmentIds = await Department.find({ head: user._id, status: "active" }).distinct("_id");
    const courses = await Course.find({ department: { $in: departmentIds } }).distinct("_id");
    scopes.push({ course: { $in: courses } });
  }
  if (roles.includes("admin") || roles.includes("principal")) return {};
  return scopes.length ? { $or: scopes } : { _id: { $exists: false } };
}

async function managementScope(user) {
  if (!(user.roles || []).includes("department_head")) return {};
  const departmentIds = await Department.find({ head: user._id, status: "active" }).distinct("_id");
  const courseIds = await Course.find({ department: { $in: departmentIds } }).distinct("_id");
  return { course: { $in: courseIds } };
}

async function validateReferences(data, currentId) {
  const merged = data;
  const subject = await Subject.findOne({ _id: merged.subject, status: "active" }).select("course semester faculty").lean();
  if (!subject) throw fail("Active subject was not found", 404);
  if (String(subject.course) !== String(merged.course) || String(subject.semester) !== String(merged.semester)) throw fail("Course and semester must match the selected subject");
  const [course, semester] = await Promise.all([
    Course.findOne({ _id: merged.course, status: "active" }).select("department").lean(),
    Semester.findById(merged.semester).select("status academicYear").lean(),
  ]);
  if (!course || !semester) throw fail("Active course and valid semester are required", 404);
  const facultySubjects = subject.faculty?.length ? await Subject.find({ faculty: { $in: subject.faculty } }).distinct("_id") : [];
  const candidates = await TimetableEntry.find({
    _id: currentId ? { $ne: currentId } : { $exists: true },
    status: "active", dayOfWeek: merged.dayOfWeek,
    $or: [{ course: merged.course, semester: merged.semester }, { room: new RegExp(`^${escapeRegex(String(merged.room).trim())}$`, "i") }, { subject: { $in: facultySubjects } }],
  }).populate({ path: "subject", select: "faculty" }).lean();
  const start = minute(merged.startTime); const end = minute(merged.endTime);
  if (start >= end) throw fail("End time must be after start time");
  const faculty = new Set((subject.faculty || []).map(String));
  const conflict = candidates.find((item) => {
    const overlaps = start < minute(item.endTime) && minute(item.startTime) < end;
    const sameFaculty = (item.subject?.faculty || []).some((id) => faculty.has(String(id?._id || id)));
    return overlaps && (String(item.course) === String(merged.course) && String(item.semester) === String(merged.semester) || String(item.room).toLowerCase() === String(merged.room).trim().toLowerCase() || sameFaculty);
  });
  if (conflict) throw fail("This time overlaps another class for the same cohort, room or faculty member", 409);
  return { subject, course };
}

exports.list = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const scope = await scopedFilter(req.user);
    const filter = { status: "active", ...scope };
    if (req.query.dayOfWeek) {
      const day = String(req.query.dayOfWeek).toLowerCase();
      if (!DAYS.has(day)) throw fail("dayOfWeek is invalid");
      filter.dayOfWeek = day;
    }
    for (const key of ["course", "semester"]) if (req.query[key]) { if (!validId(req.query[key])) throw fail(`${key} filter is invalid`); filter[key] = req.query[key]; }
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 80) : "";
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      const [subjects, courses] = await Promise.all([Subject.find({ $or: [{ name: regex }, { code: regex }] }).distinct("_id"), Course.find({ $or: [{ name: regex }, { code: regex }] }).distinct("_id")]);
      const searchClause = { $or: [{ subject: { $in: subjects } }, { course: { $in: courses } }, { room: regex }] };
      if (scope.$or) {
        delete filter.$or;
        filter.$and = [scope, searchClause];
      } else filter.$or = searchClause.$or;
    }
    const [records, total] = await Promise.all([TimetableEntry.find(filter).populate(populate).sort({ dayOfWeek: 1, startTime: 1 }).skip((page - 1) * limit).limit(limit).lean(), TimetableEntry.countDocuments(filter)]);
    return res.json({ success: true, data: { records, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } } });
  } catch (error) { return sendError(res, error); }
};

exports.create = async (req, res) => {
  try {
    const data = parseBody(req.body, true);
    await validateReferences(data);
    if ((req.user.roles || []).includes("department_head")) {
      const departmentIds = await Department.find({ head: req.user._id, status: "active" }).distinct("_id");
      if (!(await Course.exists({ _id: data.course, department: { $in: departmentIds } }))) throw fail("You can only schedule courses in your department", 403);
    }
    const record = await TimetableEntry.create({ ...data, room: String(data.room).trim(), createdBy: req.user._id });
    const populated = await TimetableEntry.findById(record._id).populate(populate);
    return res.status(201).json({ success: true, message: "Timetable entry created", data: { record: populated } });
  } catch (error) { return sendError(res, error); }
};

exports.update = async (req, res) => {
  try {
    if (!validId(req.params.id)) throw fail("Invalid timetable ID");
    const record = await TimetableEntry.findOne({ _id: req.params.id, ...await managementScope(req.user) });
    if (!record) throw fail("Timetable entry not found", 404);
    const data = parseBody(req.body);
    const merged = { ...record.toObject(), ...data };
    await validateReferences(merged, record._id);
    if ((req.user.roles || []).includes("department_head") && !(await Course.exists({ _id: merged.course, department: { $in: await Department.find({ head: req.user._id, status: "active" }).distinct("_id") } }))) throw fail("You can only schedule courses in your department", 403);
    Object.assign(record, data);
    await record.save();
    return res.json({ success: true, message: "Timetable entry updated", data: { record: await TimetableEntry.findById(record._id).populate(populate) } });
  } catch (error) { return sendError(res, error); }
};

exports.deactivate = async (req, res) => {
  try {
    if (!validId(req.params.id)) throw fail("Invalid timetable ID");
    const record = await TimetableEntry.findOne({ _id: req.params.id, ...await managementScope(req.user) });
    if (!record) throw fail("Timetable entry not found", 404);
    record.status = "inactive";
    await record.save();
    return res.json({ success: true, message: "Timetable entry deactivated", data: { record } });
  } catch (error) { return sendError(res, error); }
};
