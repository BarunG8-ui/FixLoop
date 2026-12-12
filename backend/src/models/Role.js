
const mongoose = require("mongoose");

const { ALL_PERMISSIONS } = require("../config/permissions");

const roleSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      match: [/^[a-z][a-z0-9_]{1,39}$/, "Role name must be a lowercase identifier"],
      trim: true,
      lowercase: true,
    },

    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },

    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300,
    },

    permissions: {
      type: [String],
      default: [],
      validate: {
        validator: function (permissions) {
          const isCanonicalAdmin =
            this.name === "admin" &&
            this.isSystem === true &&
            permissions.length === 1 &&
            permissions[0] === "*";
          return new Set(permissions).size === permissions.length &&
            (this.name === "admin"
              ? isCanonicalAdmin
              : !permissions.includes("*") && permissions.every((permission) => ALL_PERMISSIONS.includes(permission)));
        },
        message: "Invalid or duplicate permissions",
      },
    },

    isSystem: {
      type: Boolean,
      default: false,
      immutable: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Protect the built-in administrator role.
roleSchema.pre("validate", function () {
  if (this.name === "admin") {
    this.isSystem = true;
  }
});

roleSchema.statics.findCanonicalAdmin = function () {
  return this.findOne({
    name: "admin",
    isSystem: true,
    isActive: true,
    permissions: ["*"],
  });
};

// Index only isActive here.
// name already has unique: true above.
roleSchema.index({ isActive: 1 });

const Role = mongoose.model("Role", roleSchema);

module.exports = Role;
