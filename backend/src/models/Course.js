const mongoose = require("mongoose");

const courseSchema = new mongoose.Schema({
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 2000, default: "" },
  department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
  durationYears: { type: Number, required: true, min: 1, max: 12 },
  level: { type: String, enum: ["undergraduate", "postgraduate", "doctoral", "certificate", "other"], default: "undergraduate" },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

courseSchema.index({ code: 1 }, { unique: true });
courseSchema.index({ department: 1, status: 1, name: 1 });

module.exports = mongoose.model("Course", courseSchema);
