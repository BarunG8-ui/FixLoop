const AcademicYear = require("../models/AcademicYear");
const Semester = require("../models/Semester");
const Course = require("../models/Course");
const Subject = require("../models/Subject");
const Enrollment = require("../models/Enrollment");
const StudentProfile = require("../models/StudentProfile");
const FacultyProfile = require("../models/FacultyProfile");
const User = require("../models/User");
const { escapeRegex } = require("../utils/validation");
const {
  definitions, fail, validId, pickFields, validateReferences, buildScopeFilter,
} = require("../services/academicCatalog.service");

function respondError(res, error) {
  if (error?.code === 11000) return res.status(409).json({ success: false, message: "A record with the same unique identifier already exists" });
  if (error?.name === "ValidationError" || error?.name === "CastError") return res.status(400).json({ success: false, message: error.message });
  return res.status(error.status || 500).json({ success: false, message: error.status ? error.message : "Academic request failed" });
}

function makeFilter(definition, query) {
  const filter = {};
  const search = typeof query.search === "string" ? query.search.trim().slice(0, 100) : "";
  if (search && definition.search.length) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = definition.search.map((field) => ({ [field]: regex }));
  }
  for (const field of definition.filters) {
    const value = query[field];
    if (value === undefined || value === "") continue;
    if (["academicYear", "semester", "course", "department"].includes(field) && !validId(value)) throw fail(`Invalid ${field} filter`);
    if (field === "isCurrent") {
      if (!(["true", "false"].includes(value))) throw fail("isCurrent must be true or false");
      filter[field] = value === "true";
    } else filter[field] = value;
  }
  return filter;
}

exports.listAcademicRecords = async (req, res) => {
  try {
    const definition = definitions[req.params.resource];
    if (!definition) throw fail("Unknown academic resource", 404);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const filter = { ...makeFilter(definition, req.query), ...await buildScopeFilter(req.params.resource, req.user) };
    const requestedSort = typeof req.query.sort === "string" ? req.query.sort : "";
    let sort = definition.defaultSort;
    if (requestedSort) {
      const descending = requestedSort.startsWith("-");
      const field = descending ? requestedSort.slice(1) : requestedSort;
      if (!definition.sort.includes(field)) throw fail("Unsupported sort field");
      sort = { [field]: descending ? -1 : 1 };
    }
    const [records, total] = await Promise.all([
      definition.model.find(filter).populate(definition.populate).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
      definition.model.countDocuments(filter),
    ]);
    return res.json({ success: true, data: { records, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } } });
  } catch (error) { return respondError(res, error); }
};

exports.getAcademicRecord = async (req, res) => {
  try {
    const definition = definitions[req.params.resource];
    if (!definition) throw fail("Unknown academic resource", 404);
    if (!validId(req.params.id)) throw fail("Invalid record ID");
    const filter = { _id: req.params.id, ...await buildScopeFilter(req.params.resource, req.user) };
    const record = await definition.model.findOne(filter).populate(definition.populate);
    if (!record) throw fail("Academic record not found", 404);
    return res.json({ success: true, data: { record } });
  } catch (error) { return respondError(res, error); }
};

exports.createAcademicRecord = async (req, res) => {
  try {
    const definition = definitions[req.params.resource];
    if (!definition) throw fail("Unknown academic resource", 404);
    const data = pickFields(req.params.resource, req.body, { create: true });
    await validateReferences(req.params.resource, data);
    if (req.params.resource === "academic-years" && data.isCurrent === true) {
      const conflict = await AcademicYear.exists({ isCurrent: true });
      if (conflict) throw fail("An academic year is already marked current", 409);
    }
    if (req.params.resource === "enrollments") data.createdBy = req.user._id;
    if (req.params.resource === "academic-years") data.createdBy = req.user._id;
    if (req.params.resource === "courses") data.createdBy = req.user._id;
    const record = await definition.model.create(data);
    const populated = await definition.model.findById(record._id).populate(definition.populate);
    return res.status(201).json({ success: true, message: "Academic record created", data: { record: populated } });
  } catch (error) { return respondError(res, error); }
};

exports.updateAcademicRecord = async (req, res) => {
  try {
    const resource = req.params.resource;
    const definition = definitions[resource];
    if (!definition) throw fail("Unknown academic resource", 404);
    if (!validId(req.params.id)) throw fail("Invalid record ID");
    const filter = { _id: req.params.id, ...await buildScopeFilter(resource, req.user) };
    const record = await definition.model.findOne(filter);
    if (!record) throw fail("Academic record not found", 404);
    const data = pickFields(resource, req.body);
    const merged = { ...record.toObject(), ...data };
    await validateReferences(resource, merged);
    if (resource === "academic-years" && data.isCurrent === true && !record.isCurrent && await AcademicYear.exists({ isCurrent: true, _id: { $ne: record._id } })) throw fail("An academic year is already marked current", 409);
    Object.assign(record, data);
    await record.save();
    const populated = await definition.model.findById(record._id).populate(definition.populate);
    return res.json({ success: true, message: "Academic record updated", data: { record: populated } });
  } catch (error) { return respondError(res, error); }
};

exports.deactivateAcademicRecord = async (req, res) => {
  try {
    const definition = definitions[req.params.resource];
    if (!definition) throw fail("Unknown academic resource", 404);
    if (!validId(req.params.id)) throw fail("Invalid record ID");
    const filter = { _id: req.params.id, ...await buildScopeFilter(req.params.resource, req.user) };
    const record = await definition.model.findOne(filter);
    if (!record) throw fail("Academic record not found", 404);

    const dependencies = {
      "academic-years": () => Semester.exists({ academicYear: record._id }),
      semesters: async () => (await Enrollment.exists({ semester: record._id })) || (await Subject.exists({ semester: record._id })),
      courses: async () => (await Enrollment.exists({ course: record._id })) || (await Subject.exists({ course: record._id })),
      "student-profiles": () => Enrollment.exists({ student: record._id }),
    };
    if (dependencies[req.params.resource] && await dependencies[req.params.resource]()) throw fail("This record has dependent records and cannot be deactivated", 409);
    const status = { "academic-years": "completed", semesters: "completed", courses: "inactive", subjects: "inactive", "student-profiles": "withdrawn", "faculty-profiles": "inactive", enrollments: "withdrawn" }[req.params.resource];
    if (!status) throw fail("This record cannot be deactivated", 400);
    record.status = status;
    if (req.params.resource === "academic-years") record.isCurrent = false;
    await record.save();
    return res.json({ success: true, message: "Academic record deactivated", data: { record } });
  } catch (error) { return respondError(res, error); }
};

exports.getMyAcademicRecords = async (req, res) => {
  try {
    const profile = await StudentProfile.findOne({ user: req.user._id }).populate("department", "name code").lean();
    if (!profile) return res.json({ success: true, data: { profile: null, enrollments: [], subjects: [] } });
    const enrollments = await Enrollment.find({ student: profile._id, status: { $in: ["enrolled", "completed"] } })
      .populate("course", "code name description department").populate("academicYear", "name startDate endDate")
      .populate("semester", "name number startDate endDate").sort({ enrolledAt: -1 }).lean();
    const activeSemesterIds = enrollments.filter((item) => item.status === "enrolled").map((item) => item.semester?._id).filter(Boolean);
    const courseIds = enrollments.filter((item) => item.status === "enrolled").map((item) => item.course?._id).filter(Boolean);
    const subjects = courseIds.length && activeSemesterIds.length
      ? await Subject.find({ course: { $in: courseIds }, semester: { $in: activeSemesterIds }, status: "active" }).populate("course", "code name").populate("semester", "name number").populate("faculty", "firstName lastName email").sort({ code: 1 }).lean()
      : [];
    return res.json({ success: true, data: { profile, enrollments, subjects } });
  } catch (error) { return respondError(res, error); }
};

exports.getMyTeachingSubjects = async (req, res) => {
  try {
    const subjects = await Subject.find({ faculty: req.user._id, status: "active" })
      .populate("course", "code name department").populate("semester", "name number academicYear")
      .sort({ code: 1 }).lean();
    const facultyProfile = await FacultyProfile.findOne({ user: req.user._id }).populate("department", "name code").lean();
    const enrollments = subjects.length
      ? await Enrollment.find({ course: { $in: subjects.map((item) => item.course._id) }, semester: { $in: subjects.map((item) => item.semester._id) }, status: "enrolled" }).populate({ path: "student", populate: { path: "user", select: "firstName lastName email institutionalId" } }).lean()
      : [];
    return res.json({ success: true, data: { facultyProfile, subjects, enrollments } });
  } catch (error) { return respondError(res, error); }
};

exports.listEligibleUsers = async (req, res) => {
  try {
    const role = req.params.role;
    if (!["student", "teacher"].includes(role)) throw fail("Unsupported academic user type", 404);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 100));
    const filter = { roles: role, accountStatus: "active" };
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ firstName: regex }, { lastName: regex }, { email: regex }, { institutionalId: regex }];
    }
    const [users, total] = await Promise.all([
      User.find(filter).select("firstName lastName email institutionalId department").populate("department", "name code").sort({ firstName: 1, lastName: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    return res.json({ success: true, data: { users, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } } });
  } catch (error) { return respondError(res, error); }
};
