const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z][a-z0-9_]{1,49}$/ },
  label: { type: String, required: true, trim: true, maxlength: 80 },
  isSensitive: { type: Boolean, default: false },
  workflow: { type: String, enum: ["standard", "anti_ragging"], default: "standard" },
  isActive: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model("ComplaintCategory", schema);
