const mongoose = require("mongoose");
const Announcement = require("../models/Announcement");
const Department = require("../models/Department");
const Role = require("../models/Role");
const { USER_ROLES } = require("../models/User");
const { emitAnnouncementNotification } = require("../services/eventNotification.service");

const isId = (value) => mongoose.Types.ObjectId.isValid(value);
const roleNames = (user) => user?.roles || [];

const activeUserRoles = async (user) => {
  const roles = await Role.find({ name: { $in: roleNames(user) }, isActive: true }).select("name").lean();
  const active = roles.map((role) => role.name).filter((name) => name !== "admin");
  if (roleNames(user).includes("admin") && await Role.findCanonicalAdmin()) active.push("admin");
  return active;
};

const validateFields = async (body) => {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!title || title.length > 150 || !message || message.length > 5000) {
    throw Object.assign(new Error("Title (1–150 characters) and message (1–5000 characters) are required"), { status: 400 });
  }
  const audienceRoles = body.audienceRoles === undefined ? [] : body.audienceRoles;
  if (!Array.isArray(audienceRoles) || audienceRoles.some((role) => !USER_ROLES.includes(role)) || new Set(audienceRoles).size !== audienceRoles.length) {
    throw Object.assign(new Error("Audience roles must be unique valid roles"), { status: 400 });
  }
  let department = null;
  if (body.department) {
    if (!isId(body.department)) throw Object.assign(new Error("Invalid department ID"), { status: 400 });
    const found = await Department.findById(body.department).select("_id status");
    if (!found) throw Object.assign(new Error("Department not found"), { status: 404 });
    if (found.status !== "active") throw Object.assign(new Error("Cannot target an inactive department"), { status: 400 });
    department = found._id;
  }
  let expiresAt = null;
  if (body.expiresAt) {
    expiresAt = new Date(body.expiresAt);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) throw Object.assign(new Error("Expiry must be a valid future date"), { status: 400 });
  }
  return { title, message, audienceRoles, department, expiresAt };
};

const canManageAll = async (req) => {
  if (roleNames(req.user).includes("admin") && await Role.findCanonicalAdmin()) return true;
  const roles = await Role.find({ name: { $in: roleNames(req.user) }, isActive: true }).select("permissions");
  return roles.some((role) => (role.permissions || []).includes("announcements:publish"));
};

const canDeleteAll = async (req) => {
  if (
    roleNames(req.user).includes("admin") &&
    await Role.findCanonicalAdmin()
  ) {
    return true;
  }

  const roles = await Role.find({
    name: {
      $in: roleNames(req.user).filter((name) => name !== "admin"),
    },
    isActive: true,
  }).select("permissions");

  return roles.some((role) =>
    (role.permissions || []).includes("announcements:delete")
  );
};

const sendError = (res, error) => res.status(error.status || 500).json({ success: false, message: error.message || "Unable to process announcement" });

exports.getAnnouncements = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
    const filter = {};
    if (!(await canManageAll(req))) {
      filter.$or = [{ status: "published" }, { createdBy: req.user._id }];
    }
    if (["draft", "published", "archived"].includes(req.query.status)) filter.status = req.query.status;
    if (req.query.search?.trim()) {
      const regex = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$and = [...(filter.$and || []), { $or: [{ title: regex }, { message: regex }] }];
    }
    const [announcements, total] = await Promise.all([
      Announcement.find(filter).populate("department", "name code").populate("createdBy", "firstName lastName").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Announcement.countDocuments(filter),
    ]);
    return res.json({ success: true, data: { announcements, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } } });
  } catch (error) { return sendError(res, error); }
};

exports.getActiveAnnouncements = async (req, res) => {
  try {
    const departments = new Set(req.user.department ? [req.user.department.toString()] : []);
    const audienceRoles = await activeUserRoles(req.user);
    const headed = await Department.find({ head: req.user._id }).select("_id").lean();
    headed.forEach((item) => departments.add(item._id.toString()));
    const now = new Date();
    const announcements = await Announcement.find({
      status: "published",
      $and: [
        { $or: [{ publishAt: null }, { publishAt: { $lte: now } }] },
        { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
        { $or: [{ audienceRoles: { $size: 0 } }, { audienceRoles: { $in: audienceRoles } }] },
        { $or: [{ department: null }, { department: { $in: [...departments] } }] },
      ],
    }).populate("department", "name code").sort({ publishAt: -1, createdAt: -1 }).limit(50).lean();
    return res.json({ success: true, data: { announcements } });
  } catch (error) { return sendError(res, error); }
};

exports.createAnnouncement = async (req, res) => {
  try {
    const fields = await validateFields(req.body || {});
    const announcement = await Announcement.create({ ...fields, createdBy: req.user._id });
    return res.status(201).json({ success: true, data: { announcement } });
  } catch (error) { return sendError(res, error); }
};

exports.updateAnnouncement = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid announcement ID" });
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) return res.status(404).json({ success: false, message: "Announcement not found" });
    if (!(await canManageAll(req)) && String(announcement.createdBy) !== String(req.user._id)) return res.status(403).json({ success: false, message: "You cannot edit this announcement" });
    const fields = await validateFields(req.body || {});
    Object.assign(announcement, fields, { updatedBy: req.user._id });
    await announcement.save();
    if (announcement.status === "published") await emitAnnouncementNotification(announcement, "updated");
    return res.json({ success: true, data: { announcement } });
  } catch (error) { return sendError(res, error); }
};

exports.publishAnnouncement = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid announcement ID" });
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) return res.status(404).json({ success: false, message: "Announcement not found" });
    if (announcement.status !== "draft") return res.status(409).json({ success: false, message: "Only draft announcements can be published" });
    if (announcement.expiresAt && announcement.expiresAt <= new Date()) return res.status(400).json({ success: false, message: "Expired announcements cannot be published" });
    const published = await Announcement.findOneAndUpdate(
      { _id: announcement._id, status: "draft" },
      { $set: { status: "published", publishAt: new Date(), updatedBy: req.user._id } },
      { new: true, runValidators: true }
    );
    if (!published) return res.status(409).json({ success: false, message: "Announcement was already published" });
    await emitAnnouncementNotification(published, "published");
    return res.json({ success: true, data: { announcement: published } });
  } catch (error) { return sendError(res, error); }
};

exports.deleteAnnouncement = async (req, res) => {
  try {
    if (!isId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid announcement ID",
      });
    }

    const announcement = await Announcement.findById(req.params.id);

    if (!announcement) {
      return res.status(404).json({
        success: false,
        message: "Announcement not found",
      });
    }

    const isCreator =
      String(announcement.createdBy) === String(req.user._id);

    const hasGlobalDeletePermission = await canDeleteAll(req);

    const canDeleteOwnDraft =
      isCreator && announcement.status === "draft";

    if (!hasGlobalDeletePermission && !canDeleteOwnDraft) {
      return res.status(403).json({
        success: false,
        message: "You cannot delete this announcement",
      });
    }

    await announcement.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Announcement deleted",
    });
  } catch (error) {
    return sendError(res, error);
  }
};
