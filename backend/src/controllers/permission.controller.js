
const mongoose = require("mongoose");
const Role = require("../models/Role");
const { ALL_PERMISSIONS } = require("../config/permissions");

const formatRole = (role) => ({
  _id: role._id.toString(),
  id: role._id.toString(),
  name: role.name,
  label: role.label,
  description: role.description,
  permissions: role.permissions || [],
  permissionCount: (role.permissions || []).includes("*")
    ? ALL_PERMISSIONS.length
    : (role.permissions || []).length,
  isSuperAdmin:
    role.name === "admin" &&
    role.isSystem === true &&
    role.isActive === true &&
    JSON.stringify(role.permissions || []) === JSON.stringify(["*"]),
  isSystem: role.isSystem,
  isActive: role.isActive,
});

const createRole = async (req, res) => {
  try {
    const { name, label, description = "", permissions = [] } = req.body;
    if (typeof name !== "string" || !/^[a-z][a-z0-9_]{1,39}$/.test(name.trim())) {
      return res.status(400).json({ success: false, message: "Role name must be a lowercase identifier (2–40 characters)" });
    }
    if (name.trim().toLowerCase() === "admin") {
      return res.status(403).json({ success: false, message: "The canonical Admin role cannot be created through this endpoint" });
    }
    if (typeof label !== "string" || !label.trim() || label.trim().length > 80 || typeof description !== "string" || description.length > 300) {
      return res.status(400).json({ success: false, message: "Provide a valid role label and description" });
    }
    if (!Array.isArray(permissions) || new Set(permissions).size !== permissions.length || permissions.includes("*") || permissions.some((p) => !ALL_PERMISSIONS.includes(p))) {
      return res.status(400).json({ success: false, message: "Permissions must be a unique list of available permissions" });
    }
    if (await Role.exists({ name: name.trim().toLowerCase() })) {
      return res.status(409).json({ success: false, message: "A role with this name already exists" });
    }
    const role = await Role.create({ name: name.trim().toLowerCase(), label: label.trim(), description: description.trim(), permissions, isSystem: false, isActive: true });
    return res.status(201).json({ success: true, message: "Role created successfully", data: { role: formatRole(role) } });
  } catch (error) {
    if (error.name === "ValidationError") return res.status(400).json({ success: false, message: error.message });
    if (error.code === 11000) return res.status(409).json({ success: false, message: "A role with this name already exists" });
    console.error("Create Role Error:", error);
    return res.status(500).json({ success: false, message: "Failed to create role" });
  }
};

const updateRole = async (req, res) => {
  try {
    const { roleId } = req.params;
    const { label, description } = req.body;
    if (Object.hasOwn(req.body, "name") || Object.hasOwn(req.body, "isSystem")) {
      return res.status(400).json({ success: false, message: "Role identifiers and system status cannot be modified" });
    }
    if (!mongoose.Types.ObjectId.isValid(roleId)) return res.status(400).json({ success: false, message: "Invalid role ID" });
    if (typeof label !== "string" || !label.trim() || label.trim().length > 80 || typeof description !== "string" || description.length > 300) {
      return res.status(400).json({ success: false, message: "Provide a valid role label and description" });
    }
    const role = await Role.findById(roleId);
    if (!role) return res.status(404).json({ success: false, message: "Role not found" });
    role.label = label.trim();
    role.description = description.trim();
    await role.save();
    return res.status(200).json({ success: true, message: "Role updated successfully", data: { role: formatRole(role) } });
  } catch (error) {
    if (error.name === "ValidationError") return res.status(400).json({ success: false, message: error.message });
    console.error("Update Role Error:", error);
    return res.status(500).json({ success: false, message: "Failed to update role" });
  }
};

// ============================================
// GET LOGGED-IN USER PERMISSIONS
// GET /api/permissions/me
// ============================================
const getMyPermissions = async (req, res) => {
  try {
    const userRoles = Array.isArray(req.user.roles)
      ? req.user.roles
      : [];

    const roleNames = userRoles.filter((name) => name !== "admin");
    const roles = await Role.find({
      name: { $in: roleNames },
      isActive: true,
    }).select("name permissions");

    const permissions = [
      ...new Set(roles.flatMap((role) => (role.permissions || []).filter((permission) => permission !== "*"))),
    ];

    const adminRole = userRoles.includes("admin")
      ? await Role.findCanonicalAdmin()
      : null;
    if (adminRole) {
      permissions.push("*");
    }

    return res.status(200).json({
      success: true,
      message: "User permissions retrieved successfully",
      data: {
        roles: userRoles,
        permissions: [...new Set(permissions)],
      },
    });
  } catch (error) {
    console.error("Get My Permissions Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve user permissions",
    });
  }
};

// ============================================
// GET ALL ROLES AND THEIR PERMISSIONS
// GET /api/permissions/roles
// ============================================
const getRolePermissions = async (req, res) => {
  try {
    const roles = await Role.find().sort({ name: 1 });

    const formattedRoles = roles.map(formatRole);

    return res.status(200).json({
      success: true,
      message: "Roles and permissions retrieved successfully",
      data: {
        roles: formattedRoles,
        availablePermissions: ALL_PERMISSIONS,
      },
    });
  } catch (error) {
    console.error("Get Role Permissions Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve roles and permissions",
    });
  }
};

// ============================================
// GET AVAILABLE PERMISSIONS
// GET /api/permissions/available
// ============================================
const getAvailablePermissions = async (req, res) => {
  try {
    const groupedPermissions = ALL_PERMISSIONS.reduce(
      (groups, permission) => {
        const [category] = permission.split(":");

        if (!groups[category]) {
          groups[category] = [];
        }

        groups[category].push(permission);

        return groups;
      },
      {}
    );

    return res.status(200).json({
      success: true,
      message: "Available permissions retrieved successfully",
      data: {
        permissions: ALL_PERMISSIONS,
        groupedPermissions,
      },
    });
  } catch (error) {
    console.error("Get Available Permissions Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve available permissions",
    });
  }
};

// ============================================
// UPDATE ROLE PERMISSIONS
// PATCH /api/permissions/roles/:roleId
// ============================================
const updateRolePermissions = async (req, res) => {
  try {
    const { roleId } = req.params;
    const { permissions } = req.body;

    if (!mongoose.Types.ObjectId.isValid(roleId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role ID",
      });
    }

    if (!Array.isArray(permissions)) {
      return res.status(400).json({
        success: false,
        message: "Permissions must be an array",
      });
    }

    if (new Set(permissions).size !== permissions.length) {
      return res.status(400).json({
        success: false,
        message: "Duplicate permissions are not allowed",
      });
    }

    // Wildcard permissions are reserved for admin.
    if (permissions.includes("*")) {
      return res.status(400).json({
        success: false,
        message: "Wildcard permission cannot be assigned manually",
      });
    }

    const invalidPermissions = permissions.filter(
      (permission) => !ALL_PERMISSIONS.includes(permission)
    );

    if (invalidPermissions.length > 0) {
      return res.status(400).json({
        success: false,
        message: "One or more invalid permissions were provided",
        data: {
          invalidPermissions,
        },
      });
    }

    const role = await Role.findById(roleId);

    if (!role) {
      return res.status(404).json({
        success: false,
        message: "Role not found",
      });
    }

    if (role.name === "admin") {
      return res.status(403).json({
        success: false,
        message: "Super Admin permissions cannot be modified",
      });
    }

    if (!role.isActive) {
      return res.status(400).json({
        success: false,
        message: "Cannot modify permissions of an inactive role",
      });
    }

    role.permissions = permissions;
    await role.save();

    return res.status(200).json({
      success: true,
      message: "Role permissions updated successfully",
      data: {
        role: {
          _id: role._id.toString(),
          id: role._id.toString(),
          name: role.name,
          label: role.label,
          description: role.description,
          permissions: role.permissions,
          permissionCount: role.permissions.length,
          isSystem: role.isSystem,
          isActive: role.isActive,
        },
      },
    });
  } catch (error) {
    console.error("Update Role Permissions Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update role permissions",
    });
  }
};

// ============================================
// ACTIVATE / DEACTIVATE ROLE
// PATCH /api/permissions/roles/:roleId/status
// ============================================
const updateRoleStatus = async (req, res) => {
  try {
    const { roleId } = req.params;
    const { isActive } = req.body;

    if (!mongoose.Types.ObjectId.isValid(roleId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role ID",
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false",
      });
    }

    const role = await Role.findById(roleId);

    if (!role) {
      return res.status(404).json({
        success: false,
        message: "Role not found",
      });
    }

    // Admin must always remain active.
    if (role.name === "admin" && !isActive) {
      return res.status(403).json({
        success: false,
        message: "Super Admin role cannot be deactivated",
      });
    }

    role.isActive = isActive;
    await role.save();

    return res.status(200).json({
      success: true,
      message: `Role ${isActive ? "activated" : "deactivated"} successfully`,
      data: {
        role: {
          _id: role._id.toString(),
          id: role._id.toString(),
          name: role.name,
          label: role.label,
          isActive: role.isActive,
        },
      },
    });
  } catch (error) {
    console.error("Update Role Status Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update role status",
    });
  }
};

// ============================================
// EXPORT CONTROLLERS
// ============================================
module.exports = {
  getMyPermissions,
  createRole,
  updateRole,
  getRolePermissions,
  getAvailablePermissions,
  updateRolePermissions,
  updateRoleStatus,
};
