
const mongoose = require("mongoose");

const systemSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "main",
    },

    institution: {
      name: {
        type: String,
        default: "FixLoop",
        trim: true,
      },
      email: {
        type: String,
        default: "",
        trim: true,
      },
      phone: {
        type: String,
        default: "",
        trim: true,
      },
      address: {
        type: String,
        default: "",
        trim: true,
      },
    },

    registration: {
      allowStudentRegistration: {
        type: Boolean,
        default: true,
      },
      allowStaffRegistration: {
        type: Boolean,
        default: false,
      },
      requireEmailVerification: {
        type: Boolean,
        default: true,
      },
      requireStudentApproval: { type: Boolean, default: false },
    },

    security: {
      sessionTimeoutMinutes: {
        type: Number,
        default: 30,
        min: 5,
        max: 1440,
      },
      maxLoginAttempts: {
        type: Number,
        default: 5,
        min: 3,
        max: 20,
      },
      minimumPasswordLength: { type: Number, default: 8, min: 8, max: 64 },
    },

    notifications: {
      emailNotifications: {
        type: Boolean,
        default: true,
      },
      systemNotifications: {
        type: Boolean,
        default: true,
      },
    },

    maintenanceMode: {
      type: Boolean,
      default: false,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model(
  "SystemSetting",
  systemSettingSchema
);
