
const SystemSetting = require("../models/SystemSetting");

// ==========================================
// GET SYSTEM SETTINGS
// GET /api/settings
// ==========================================
const getSystemSettings = async (req, res) => {
  try {
    let settings = await SystemSetting.findOne({ key: "main" })
      .select("-__v")
      .lean();

    // Create default settings if they do not exist.
    if (!settings) {
      const newSettings = await SystemSetting.create({
        key: "main",
      });

      settings = newSettings.toObject();
    }

    return res.status(200).json({
      success: true,
      message: "System settings retrieved successfully",
      data: settings,
    });
  } catch (error) {
    console.error("Get System Settings Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve system settings",
    });
  }
};

// ==========================================
// UPDATE SYSTEM SETTINGS
// PUT /api/settings
// ==========================================
const updateSystemSettings = async (req, res) => {
  try {
    const {
      institution,
      registration,
      security,
      notifications,
      maintenanceMode,
    } = req.body;

    const allowedSections = {
      institution: [
        "name",
        "email",
        "phone",
        "address",
      ],
      registration: [
        "allowStudentRegistration",
        "allowStaffRegistration",
        "requireEmailVerification",
        "requireStudentApproval",
      ],
      security: [
        "sessionTimeoutMinutes",
        "maxLoginAttempts",
        "minimumPasswordLength",
      ],
      notifications: [
        "emailNotifications",
        "systemNotifications",
      ],
    };

    const updates = {};

    // Validate and prepare institution settings.
    if (institution !== undefined) {
      if (
        !institution ||
        typeof institution !== "object" ||
        Array.isArray(institution)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid institution settings",
        });
      }

      for (const field of allowedSections.institution) {
        if (institution[field] !== undefined) {
          if (typeof institution[field] !== "string") {
            return res.status(400).json({
              success: false,
              message: `Institution ${field} must be a string`,
            });
          }

          updates[`institution.${field}`] =
            institution[field].trim();
        }
      }
    }

    // Validate registration settings.
    if (registration !== undefined) {
      if (
        !registration ||
        typeof registration !== "object" ||
        Array.isArray(registration)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid registration settings",
        });
      }

      for (const field of allowedSections.registration) {
        if (registration[field] !== undefined) {
          if (typeof registration[field] !== "boolean") {
            return res.status(400).json({
              success: false,
              message: `${field} must be true or false`,
            });
          }

          updates[`registration.${field}`] =
            registration[field];
        }
      }
    }

    // Validate security settings.
    if (security !== undefined) {
      if (
        !security ||
        typeof security !== "object" ||
        Array.isArray(security)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid security settings",
        });
      }

      for (const field of allowedSections.security) {
        if (security[field] !== undefined) {
          const value = security[field];

          if (
            !Number.isInteger(value) ||
            (field === "sessionTimeoutMinutes" &&
              (value < 5 || value > 1440)) ||
            (field === "maxLoginAttempts" &&
              (value < 3 || value > 20)) ||
            (field === "minimumPasswordLength" && (value < 8 || value > 64))
          ) {
            return res.status(400).json({
              success: false,
              message: `Invalid value for ${field}`,
            });
          }

          updates[`security.${field}`] = value;
        }
      }
    }

    // Validate notification settings.
    if (notifications !== undefined) {
      if (
        !notifications ||
        typeof notifications !== "object" ||
        Array.isArray(notifications)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid notification settings",
        });
      }

      for (const field of allowedSections.notifications) {
        if (notifications[field] !== undefined) {
          if (typeof notifications[field] !== "boolean") {
            return res.status(400).json({
              success: false,
              message: `${field} must be true or false`,
            });
          }

          updates[`notifications.${field}`] =
            notifications[field];
        }
      }
    }

    // Validate maintenance mode.
    if (maintenanceMode !== undefined) {
      if (typeof maintenanceMode !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "maintenanceMode must be true or false",
        });
      }

      updates.maintenanceMode = maintenanceMode;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid settings were provided",
      });
    }

    updates.updatedBy = req.user._id;

    const settings = await SystemSetting.findOneAndUpdate(
      { key: "main" },
      {
        $set: updates,
        $setOnInsert: { key: "main" },
      },
      {
        returnDocument: "after",
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    ).select("-__v");

    return res.status(200).json({
      success: true,
      message: "System settings updated successfully",
      data: settings,
    });
  } catch (error) {
    console.error("Update System Settings Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update system settings",
    });
  }
};

module.exports = {
  getSystemSettings,
  updateSystemSettings,
};
