
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const USER_ROLES = [
  "student",
  "teacher",
  "staff",
  "principal",
  "admin",
  "anti_ragging_council",
  "event_coordinator",
  "department_head",
  "sqa_officer",
];

const userSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: [true, "First name is required"],
      trim: true,
      minlength: 2,
      maxlength: 50,
    },

    lastName: {
      type: String,
      required: [true, "Last name is required"],
      trim: true,
      minlength: 1,
      maxlength: 50,
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "Please provide a valid email address",
      ],
    },

    institutionalId: {
      type: String,
      trim: true,
      maxlength: 80,
      sparse: true,
      unique: true,
    },

    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 8,
      maxlength: 72,
      select: false,
      validate: {
        validator: (value) =>
          Buffer.byteLength(value, "utf8") <= 72,
        message: "Password must not exceed 72 UTF-8 bytes",
      },
    },

    passwordChangedAt: { type: Date, default: null },
    mustChangePassword: { type: Boolean, default: false },
    failedLoginAttempts: { type: Number, default: 0, min: 0 },
    lockUntil: { type: Date, default: null },

    roles: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
        },
      ],
      default: ["student"],
      validate: {
        validator: (roles) =>
          roles.length > 0 &&
          new Set(roles).size === roles.length,
        message: "Roles must be non-empty and unique",
      },
    },

    accountStatus: {
      type: String,
      enum: ["active", "pending", "suspended", "disabled"],
      default: "active",
    },

    // JWT session invalidation
    tokenVersion: {
      type: Number,
      default: 0,
      min: 0,
    },

    emailVerified: {
      type: Boolean,
      default: false,
    },

    // Public student registration email verification
    emailVerificationTokenHash: {
      type: String,
      select: false,
      default: undefined,
    },

    emailVerificationExpiresAt: {
      type: Date,
      default: null,
    },

    // Invitation verification
    invitationTokenHash: {
      type: String,
      select: false,
      default: undefined,
    },

    invitationExpiresAt: {
      type: Date,
      default: null,
    },

    // Password reset
    passwordResetTokenHash: {
      type: String,
      select: false,
      default: undefined,
    },

    passwordResetExpiresAt: {
      type: Date,
      default: null,
    },

    // Super Admin email change verification
    emailChangeTarget: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
      select: false,
      default: undefined,
    },

    emailChangeTokenHash: {
      type: String,
      select: false,
      default: undefined,
    },

    emailChangeExpiresAt: {
      type: Date,
      default: null,
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 20,
    },

    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
    },

    requestedCourse: { type: mongoose.Schema.Types.ObjectId, ref: "Course", default: null },
    admissionYear: { type: Number, min: 1900, max: 2200, default: null },

    profileImage: {
      type: String,
      default: null,
    },

    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Hash password before saving.
userSchema.pre("save", async function () {
  if (!this.isModified("password")) {
    return;
  }

  this.password = await bcrypt.hash(this.password, 12);
});

// Compare entered password with stored hash.
userSchema.methods.comparePassword = async function (
  enteredPassword
) {
  return bcrypt.compare(enteredPassword, this.password);
};

// Never expose sensitive fields.
userSchema.set("toJSON", {
  transform: function (document, returnedObject) {
    delete returnedObject.password;
    delete returnedObject.invitationTokenHash;
    delete returnedObject.passwordResetTokenHash;
    delete returnedObject.emailChangeTokenHash;
    delete returnedObject.emailChangeTarget;
    delete returnedObject.emailVerificationTokenHash;
    delete returnedObject.emailVerificationExpiresAt;

    return returnedObject;
  },
});

userSchema.index({ roles: 1, accountStatus: 1 });
userSchema.index({ accountStatus: 1, emailVerified: 1 });
userSchema.index({ lastLoginAt: -1 });

const User = mongoose.model("User", userSchema);

module.exports = User;
module.exports.USER_ROLES = USER_ROLES;
