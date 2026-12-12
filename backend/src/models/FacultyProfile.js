const mongoose = require("mongoose");

const facultyProfileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  employeeNumber: { type: String, required: true, trim: true, uppercase: true, maxlength: 40, unique: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
  designation: { type: String, required: true, trim: true, maxlength: 100 },
  joinedAt: { type: Date, required: true },
  status: { type: String, enum: ["active", "inactive", "on_leave"], default: "active" },
}, { timestamps: true });

facultyProfileSchema.index({ department: 1, status: 1 });

module.exports = mongoose.model("FacultyProfile", facultyProfileSchema);
