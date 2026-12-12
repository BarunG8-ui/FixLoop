const mongoose = require("mongoose");

const academicYearSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 4, maxlength: 40 },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  status: { type: String, enum: ["planned", "active", "completed"], default: "planned" },
  isCurrent: { type: Boolean, default: false },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

academicYearSchema.pre("validate", function () {
  if (this.startDate && this.endDate && this.startDate >= this.endDate) this.invalidate("endDate", "End date must be after start date");
});
academicYearSchema.index({ name: 1 }, { unique: true });
academicYearSchema.index({ isCurrent: 1 }, { unique: true, partialFilterExpression: { isCurrent: true } });
academicYearSchema.index({ status: 1, startDate: 1 });

module.exports = mongoose.model("AcademicYear", academicYearSchema);
