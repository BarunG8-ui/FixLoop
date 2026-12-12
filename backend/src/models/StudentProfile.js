const mongoose = require("mongoose");

const studentProfileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  studentNumber: { type: String, required: true, trim: true, uppercase: true, maxlength: 40, unique: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
  dateOfBirth: { type: Date, default: null },
  admissionDate: { type: Date, required: true },
  guardianName: { type: String, trim: true, maxlength: 120, default: "" },
  guardianEmail: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
  guardianPhone: { type: String, trim: true, maxlength: 25, default: "" },
  address: { type: String, trim: true, maxlength: 500, default: "" },
  status: { type: String, enum: ["active", "graduated", "withdrawn", "suspended"], default: "active" },
}, { timestamps: true });

studentProfileSchema.index({ department: 1, status: 1 });

module.exports = mongoose.model("StudentProfile", studentProfileSchema);
