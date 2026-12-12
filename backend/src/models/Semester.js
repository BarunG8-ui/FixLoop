const mongoose = require("mongoose");

const semesterSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  number: { type: Number, required: true, min: 1, max: 20 },
  academicYear: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicYear", required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  status: { type: String, enum: ["planned", "active", "completed"], default: "planned" },
}, { timestamps: true });

semesterSchema.pre("validate", function () {
  if (this.startDate && this.endDate && this.startDate >= this.endDate) this.invalidate("endDate", "End date must be after start date");
});
semesterSchema.index({ academicYear: 1, number: 1 }, { unique: true });
semesterSchema.index({ status: 1, startDate: 1 });

module.exports = mongoose.model("Semester", semesterSchema);
