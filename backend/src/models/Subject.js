const mongoose = require("mongoose");

const subjectSchema = new mongoose.Schema({
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
  semester: { type: mongoose.Schema.Types.ObjectId, ref: "Semester", required: true },
  credits: { type: Number, required: true, min: 0, max: 60 },
  faculty: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  status: { type: String, enum: ["active", "inactive"], default: "active" },
}, { timestamps: true });

subjectSchema.index({ course: 1, semester: 1, code: 1 }, { unique: true });
subjectSchema.index({ faculty: 1, semester: 1, status: 1 });

module.exports = mongoose.model("Subject", subjectSchema);
