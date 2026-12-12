const mongoose = require("mongoose");

const attendanceMarkSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: "StudentProfile", required: true },
  status: { type: String, enum: ["present", "absent", "late", "excused"], required: true },
  remarks: { type: String, trim: true, maxlength: 300, default: "" },
}, { _id: false });

const attendanceSessionSchema = new mongoose.Schema({
  faculty: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
  subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
  academicYear: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicYear", required: true },
  semester: { type: mongoose.Schema.Types.ObjectId, ref: "Semester", required: true },
  classSession: { type: mongoose.Schema.Types.ObjectId, ref: "TimetableEntry", default: null },
  date: { type: Date, required: true },
  attendance: {
    type: [attendanceMarkSchema],
    required: true,
    validate: {
      validator(marks) { return marks.length > 0 && new Set(marks.map((mark) => String(mark.student))).size === marks.length; },
      message: "Attendance must contain unique student records",
    },
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

attendanceSessionSchema.index({ classSession: 1, date: 1 }, {
  unique: true,
  partialFilterExpression: { classSession: { $type: "objectId" } },
});
attendanceSessionSchema.index({ subject: 1, course: 1, semester: 1, date: 1 }, {
  unique: true,
  partialFilterExpression: { classSession: null },
});
attendanceSessionSchema.index({ faculty: 1, date: -1, subject: 1 });
attendanceSessionSchema.index({ department: 1, semester: 1, date: -1 });
attendanceSessionSchema.index({ "attendance.student": 1, date: -1 });

module.exports = mongoose.model("AttendanceSession", attendanceSessionSchema);
