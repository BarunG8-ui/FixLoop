
const mongoose = require("mongoose");

const findingSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },

    description: {
      type: String,
      default: "",
      maxlength: 3000
    },

    severity: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "medium"
    },

    status: {
      type: String,
      enum: [
        "open",
        "in_progress",
        "resolved",
        "accepted_risk"
      ],
      default: "open"
    },

    correctiveAction: {
      type: String,
      default: ""
    },

    dueDate: {
      type: Date,
      default: null
    },

    assignedTo: {
      type: require("mongoose").Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    resolvedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

const qualityAuditSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },

    scope: {
      type: String,
      required: true,
      trim: true
    },

    objective: {
      type: String,
      default: ""
    },

    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null
    },

    status: {
      type: String,
      enum: [
        "planned",
        "in_progress",
        "completed",
        "cancelled"
      ],
      default: "planned"
    },

    scheduledAt: Date,
    completedAt: Date,

    findings: {
      type: [findingSchema],
      default: []
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

qualityAuditSchema.index({ createdAt: -1 });
qualityAuditSchema.index({ status: 1, scheduledAt: 1 });
qualityAuditSchema.index({ department: 1, status: 1 });
qualityAuditSchema.index({ "findings.assignedTo": 1 });

module.exports = mongoose.model(
  "QualityAudit",
  qualityAuditSchema
);
