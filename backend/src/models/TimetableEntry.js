const mongoose = require("mongoose");

const timetableEntrySchema = new mongoose.Schema({
  subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
  semester: { type: mongoose.Schema.Types.ObjectId, ref: "Semester", required: true },
  dayOfWeek: { type: String, enum: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"], required: true, lowercase: true },
  startTime: { type: String, required: true, match: [/^([01]\d|2[0-3]):[0-5]\d$/, "Start time must use HH:mm"] },
  endTime: { type: String, required: true, match: [/^([01]\d|2[0-3]):[0-5]\d$/, "End time must use HH:mm"] },
  room: { type: String, required: true, trim: true, maxlength: 80 },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

const minutes = (value) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value || "")) return NaN;
  const [hours, mins] = value.split(":").map(Number);
  return hours * 60 + mins;
};

timetableEntrySchema.pre("validate", function () {
  if (minutes(this.startTime) >= minutes(this.endTime)) this.invalidate("endTime", "End time must be after start time");
});

timetableEntrySchema.index({ semester: 1, course: 1, dayOfWeek: 1, status: 1 });
timetableEntrySchema.index({ subject: 1, dayOfWeek: 1, status: 1 });
timetableEntrySchema.index({ dayOfWeek: 1, room: 1, startTime: 1, status: 1 });

module.exports = mongoose.model("TimetableEntry", timetableEntrySchema);
