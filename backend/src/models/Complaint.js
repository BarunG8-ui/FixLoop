
const mongoose = require("mongoose");
const crypto = require("crypto");

// ============================================
// FIXLOOP COMPLAINT MODEL
// ============================================

const COMPLAINT_CATEGORIES = [
  "academic",
  "infrastructure",
  "ragging",
  "harassment",
  "facilities",
  "cleanliness",
  "safety",
  "administrative",
  "other",
  "examinations_results",
  "admission",
  "fee_refund",
  "scholarship",
  "hostel_infrastructure",
  "faculty_staff",
  "harassment_discrimination",
  "general_institutional",
];

const COMPLAINT_PRIORITIES = [
  "low",
  "medium",
  "high",
  "urgent",
];

const COMPLAINT_STATUSES = [
  "submitted",
  "under_review",
  "assigned",
  "in_progress",
  "awaiting_clarification",
  "resolved",
  "rejected",
  "closed",
];

// ============================================
// COMPLAINT HISTORY
// ============================================

const complaintHistorySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: [
        "submitted",
        "reviewed",
        "assigned",
        "status_changed",
        "resolved",
        "rejected",
        "reopened",
        "reminder_sent",
        "clarification_requested",
        "closed",
        "escalated",
        "public_update",
      ],
      required: true,
    },

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    actorType: { type: String, enum: ["user", "system"], default: "user" },

    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    previousStatus: {
      type: String,
      enum: COMPLAINT_STATUSES,
      default: null,
    },

    newStatus: {
      type: String,
      enum: COMPLAINT_STATUSES,
      default: null,
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: true,
  }
);

// ============================================
// MAIN COMPLAINT SCHEMA
// ============================================

const complaintSchema = new mongoose.Schema(
  {
    // Unique complaint tracking number
    complaintNumber: {
      type: String,
      unique: true,
      immutable: true,
      default: () => {
        const randomCode = crypto
          .randomBytes(3)
          .toString("hex")
          .toUpperCase();

        return `FL-${Date.now()}-${randomCode}`;
      },
    },

    // Complaint title
    title: {
      type: String,
      required: [true, "Complaint title is required"],
      trim: true,
      minlength: 5,
      maxlength: 150,
    },

    // Detailed complaint description
    description: {
      type: String,
      required: [true, "Complaint description is required"],
      trim: true,
      minlength: 10,
      maxlength: 5000,
    },

    // Complaint category
    category: {
      type: String,
      required: [true, "Complaint category is required"],
      trim: true,
    },
    stakeholderCategory: {
      type: String,
      enum: ["students", "teaching_faculty", "non_teaching_staff", "institutional_representative"],
      default: undefined,
    },
    incidentDate: { type: Date, default: null },
    location: { type: String, trim: true, maxlength: 200, default: "" },
    requestedResolution: { type: String, trim: true, maxlength: 1000, default: "" },

    // Complaint priority
    priority: {
      type: String,
      enum: COMPLAINT_PRIORITIES,
      default: "medium",
    },

    // Current complaint status
    status: {
      type: String,
      enum: COMPLAINT_STATUSES,
      default: "submitted",
    },

    // Person who submitted the complaint
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    submissionKey: { type: String, select: false, trim: true, maxlength: 128, default: undefined },

    // Staff member or council handling complaint
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Related department
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
    },

    // Resolution information
    resolution: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: "",
    },

    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    resolvedAt: {
      type: Date,
      default: null,
    },

    dueAt: { type: Date, default: null, index: true },
    reminderSentAt: { type: Date, default: null },
    lastUserReminderAt: { type: Date, default: null },
    escalatedAt: { type: Date, default: null },
    isConfidential: { type: Boolean, default: false, index: true },
    workflow: {
      type: String,
      enum: ["standard", "anti_ragging"],
      default: "standard",
      index: true,
    },

    // Rejection information
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    // Complete complaint activity history
    history: {
      type: [complaintHistorySchema],
      default: [],
    },

    internalRemarks: {
      type: [{
        performedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        description: { type: String, trim: true, required: true, maxlength: 1000 },
        createdAt: { type: Date, default: Date.now },
      }],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ============================================
// DATABASE INDEXES
// ============================================

complaintSchema.index({
  submittedBy: 1,
  createdAt: -1,
});

complaintSchema.index({ submittedBy: 1, submissionKey: 1 }, { unique: true, partialFilterExpression: { submissionKey: { $type: "string" } } });

complaintSchema.index({
  assignedTo: 1,
  status: 1,
});

complaintSchema.index({
  department: 1,
  status: 1,
});

complaintSchema.index({
  status: 1,
  createdAt: -1,
});

complaintSchema.index({
  category: 1,
  priority: 1,
});

// ============================================
// EXPORT MODEL AND ENUMS
// ============================================

const Complaint = mongoose.model(
  "Complaint",
  complaintSchema
);

module.exports = Complaint;

module.exports.COMPLAINT_CATEGORIES =
  COMPLAINT_CATEGORIES;

module.exports.COMPLAINT_PRIORITIES =
  COMPLAINT_PRIORITIES;

module.exports.COMPLAINT_STATUSES =
  COMPLAINT_STATUSES;
