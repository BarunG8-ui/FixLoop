const mongoose = require("mongoose");

const enrollmentSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: "StudentProfile", required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
  academicYear: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicYear", required: true },
  semester: { type: mongoose.Schema.Types.ObjectId, ref: "Semester", required: true },
  enrolledAt: { type: Date, default: Date.now },
  status: { type: String, enum: ["enrolled", "completed", "withdrawn", "deferred"], default: "enrolled" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

enrollmentSchema.index({ student: 1, semester: 1 }, { unique: true });
enrollmentSchema.index({ course: 1, academicYear: 1, semester: 1, status: 1 });

module.exports = mongoose.model("Enrollment", enrollmentSchema);
