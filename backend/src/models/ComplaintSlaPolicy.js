const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  key: { type: String, default: "main", unique: true, immutable: true },
  enabled: { type: Boolean, default: true },
  studentWorkingDays: { type: Number, default: 20, min: 1, max: 365 },
  staffWorkingDays: { type: Number, default: 15, min: 1, max: 365 },
  reminderLeadDays: { type: Number, default: 3, min: 0, max: 90 },
  escalationAfterDays: { type: Number, default: 0, min: 0, max: 365 },
  holidays: [{ type: Date }],
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model("ComplaintSlaPolicy", schema);
