const mongoose = require("mongoose");

const announcementSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 150 },
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  audienceRoles: { type: [String], default: [] },
  department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
  status: { type: String, enum: ["draft", "published", "archived"], default: "draft", index: true },
  publishAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
}, { timestamps: true });

announcementSchema.index({ status: 1, publishAt: 1, expiresAt: 1, department: 1 });

module.exports = mongoose.model("Announcement", announcementSchema);
