
import { useCallback, useEffect, useState } from "react";
import {
  Save,
  Settings,
  Building2,
  UserPlus,
  ShieldCheck,
  Bell,
  Wrench,
  RefreshCw,
} from "lucide-react";

import AdminSidebar from "../../components/admin/AdminSidebar";
import { useAuth } from "../../context/AuthContext";
import {
  getSystemSettings,
  updateSystemSettings,
} from "../../services/settingsService";
import "./SystemSettings.css";
import { ADMIN_TERMINOLOGY } from "../../terminology";

const defaultSettings = {
  institution: {
    name: "FixLoop",
    email: "",
    phone: "",
    address: "",
  },
  registration: {
    allowStudentRegistration: true,
    allowStaffRegistration: false,
    requireEmailVerification: true,
    requireStudentApproval: false,
  },
  security: {
    sessionTimeoutMinutes: 30,
    maxLoginAttempts: 5,
    minimumPasswordLength: 8,
  },
  notifications: {
    emailNotifications: true,
    systemNotifications: true,
  },
  maintenanceMode: false,
};

const Toggle = ({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}) => (
  <div className={`settings-toggle ${disabled ? "disabled" : ""}`}>
    <div className="settings-toggle-info">
      <h4>{label}</h4>
      {description && <p>{description}</p>}
    </div>

    <label className="settings-switch">
      <input
        type="checkbox"
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="settings-switch-slider" />
    </label>
  </div>
);

function SystemSettings() {
  const { logout, hasPermission } = useAuth();

  const canUpdateSettings = hasPermission("settings:update");

  const [settings, setSettings] = useState(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getSystemSettings();

      if (response?.success && response.data) {
        setSettings({
          ...defaultSettings,
          ...response.data,
          institution: {
            ...defaultSettings.institution,
            ...(response.data.institution || {}),
          },
          registration: {
            ...defaultSettings.registration,
            ...(response.data.registration || {}),
          },
          security: {
            ...defaultSettings.security,
            ...(response.data.security || {}),
          },
          notifications: {
            ...defaultSettings.notifications,
            ...(response.data.notifications || {}),
          },
        });
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load system settings."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const updateSection = (section, field, value) => {
    setSettings((previous) => ({
      ...previous,
      [section]: {
        ...previous[section],
        [field]: value,
      },
    }));
  };

  const updateRootSetting = (field, value) => {
    setSettings((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const handleSave = async (event) => {
    event.preventDefault();

    if (!canUpdateSettings) {
      setError("You do not have permission to update settings.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await updateSystemSettings(settings);

      if (response?.success) {
        if (response.data) {
          setSettings((previous) => ({
            ...previous,
            ...response.data,
            institution: {
              ...previous.institution,
              ...(response.data.institution || {}),
            },
            registration: {
              ...previous.registration,
              ...(response.data.registration || {}),
            },
            security: {
              ...previous.security,
              ...(response.data.security || {}),
            },
            notifications: {
              ...previous.notifications,
              ...(response.data.notifications || {}),
            },
          }));
        }

        setSuccess("System settings saved successfully.");
      } else {
        setError(response?.message || "Unable to save settings.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "An error occurred while saving settings."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
  };

  if (loading) {
    return (
      <div className="admin-layout">
        <AdminSidebar activePath="/admin/settings" onLogout={handleLogout} />
        <main className="admin-main">
          <div className="settings-loading">
            <RefreshCw className="settings-loading-icon" size={24} />
            <p>Loading system settings...</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="admin-layout">
      <AdminSidebar
        activePath="/admin/settings"
        onLogout={handleLogout}
      />

      <main className="admin-main">
        <div className="settings-page">
          <div className="settings-header">
            <div>
              <div className="settings-title-row">
                <Settings size={26} />
                <h1>{ADMIN_TERMINOLOGY.configuration}</h1>
              </div>
              <p>
                Manage your FixLoop platform configuration and preferences.
              </p>
            </div>
          </div>

          {!canUpdateSettings && (
            <div className="settings-info-message">
              You have read-only access. You can view settings but cannot
              modify them.
            </div>
          )}

          {error && (
            <div className="settings-alert settings-alert-error">
              {error}
            </div>
          )}

          {success && (
            <div className="settings-alert settings-alert-success">
              {success}
            </div>
          )}

          <form onSubmit={handleSave}>
            <section className="settings-card">
              <div className="settings-card-header">
                <Building2 size={21} />
                <div>
                  <h2>Institution Information</h2>
                  <p>Basic information about your institution.</p>
                </div>
              </div>

              <div className="settings-form-grid">
                <div className="settings-form-group">
                  <label htmlFor="institution-name">
                    Institution Name
                  </label>
                  <input
                    id="institution-name"
                    type="text"
                    value={settings.institution.name}
                    disabled={!canUpdateSettings}
                    onChange={(event) =>
                      updateSection(
                        "institution",
                        "name",
                        event.target.value
                      )
                    }
                    required
                  />
                </div>

                <div className="settings-form-group">
                  <label htmlFor="institution-email">
                    Contact Email
                  </label>
                  <input
                    id="institution-email"
                    type="email"
                    value={settings.institution.email}
                    disabled={!canUpdateSettings}
                    onChange={(event) =>
                      updateSection(
                        "institution",
                        "email",
                        event.target.value
                      )
                    }
                  />
                </div>

                <div className="settings-form-group">
                  <label htmlFor="institution-phone">
                    Contact Phone
                  </label>
                  <input
                    id="institution-phone"
                    type="tel"
                    value={settings.institution.phone}
                    disabled={!canUpdateSettings}
                    onChange={(event) =>
                      updateSection(
                        "institution",
                        "phone",
                        event.target.value
                      )
                    }
                  />
                </div>

                <div className="settings-form-group settings-full-width">
                  <label htmlFor="institution-address">
                    Institution Address
                  </label>
                  <textarea
                    id="institution-address"
                    rows="3"
                    value={settings.institution.address}
                    disabled={!canUpdateSettings}
                    onChange={(event) =>
                      updateSection(
                        "institution",
                        "address",
                        event.target.value
                      )
                    }
                  />
                </div>
              </div>
            </section>

            <section className="settings-card">
              <div className="settings-card-header">
                <UserPlus size={21} />
                <div>
                  <h2>Registration Settings</h2>
                  <p>Control registration options for platform users.</p>
                </div>
              </div>

              <div className="settings-toggle-list">
                <Toggle
                  label="Student Registration"
                  description="Allow new students to register on the platform."
                  checked={settings.registration.allowStudentRegistration}
                  disabled={!canUpdateSettings}
                  onChange={(value) =>
                    updateSection(
                      "registration",
                      "allowStudentRegistration",
                      value
                    )
                  }
                />

                <Toggle
                  label="Staff Registration"
                  description="Allow staff members to register on the platform."
                  checked={settings.registration.allowStaffRegistration}
                  disabled={!canUpdateSettings}
                  onChange={(value) =>
                    updateSection(
                      "registration",
                      "allowStaffRegistration",
                      value
                    )
                  }
                />

                <Toggle
                  label="Require Email Verification"
                  description="Require users to verify their email address."
                  checked={settings.registration.requireEmailVerification}
                  disabled={!canUpdateSettings}
                  onChange={(value) =>
                    updateSection(
                      "registration",
                      "requireEmailVerification",
                      value
                    )
                  }
                />

                <Toggle
                  label="Require Student Approval"
                  description="Keep verified student registrations pending until an administrator approves them."
                  checked={settings.registration.requireStudentApproval}
                  disabled={!canUpdateSettings}
                  onChange={(value) => updateSection("registration", "requireStudentApproval", value)}
                />
              </div>
            </section>

            <section className="settings-card">
              <div className="settings-card-header">
                <ShieldCheck size={21} />
                <div>
                  <h2>Security Settings</h2>
                  <p>Configure session and login limits.</p>
                </div>
              </div>

              <div className="settings-form-grid">
                <div className="settings-form-group">
                  <label htmlFor="session-timeout">
                    Session Timeout (minutes)
                  </label>
                  <input
                    id="session-timeout"
                    type="number"
                    min="5"
                    max="1440"
                    value={settings.security.sessionTimeoutMinutes}
                    disabled={!canUpdateSettings}
                    onChange={(event) =>
                      updateSection(
                        "security",
                        "sessionTimeoutMinutes",
                        Number(event.target.value)
                      )
                    }
                    required
                  />
                  <small>Allowed range: 5–1440 minutes.</small>
                </div>

                <div className="settings-form-group">
                  <label htmlFor="max-login-attempts">
                    Maximum Login Attempts
                  </label>
                  <input
                    id="max-login-attempts"
                    type="number"
                    min="3"
                    max="20"
                    value={settings.security.maxLoginAttempts}
                    disabled={!canUpdateSettings}
                    onChange={(event) =>
                      updateSection(
                        "security",
                        "maxLoginAttempts",
                        Number(event.target.value)
                      )
                    }
                    required
                  />
                  <small>Allowed range: 3–20 attempts.</small>
                </div>
                <div className="settings-form-group">
                  <label htmlFor="minimum-password-length">Minimum Password Length</label>
                  <input id="minimum-password-length" type="number" min="8" max="64" value={settings.security.minimumPasswordLength} disabled={!canUpdateSettings} onChange={(event) => updateSection("security", "minimumPasswordLength", Number(event.target.value))} required />
                  <small>Allowed range: 8–64 characters, plus a letter and a number.</small>
                </div>
              </div>
            </section>

            <section className="settings-card">
              <div className="settings-card-header">
                <Bell size={21} />
                <div>
                  <h2>Notification Settings</h2>
                  <p>Manage platform notification preferences.</p>
                </div>
              </div>

              <div className="settings-toggle-list">
                <Toggle
                  label="Email Notifications"
                  description="Enable email notification preferences."
                  checked={settings.notifications.emailNotifications}
                  disabled={!canUpdateSettings}
                  onChange={(value) =>
                    updateSection(
                      "notifications",
                      "emailNotifications",
                      value
                    )
                  }
                />

                <Toggle
                  label="System Notifications"
                  description="Enable in-platform system notifications."
                  checked={settings.notifications.systemNotifications}
                  disabled={!canUpdateSettings}
                  onChange={(value) =>
                    updateSection(
                      "notifications",
                      "systemNotifications",
                      value
                    )
                  }
                />
              </div>
            </section>

            <section className="settings-card">
              <div className="settings-card-header">
                <Wrench size={21} />
                <div>
                  <h2>Maintenance Mode</h2>
                  <p>Configure the platform maintenance setting.</p>
                </div>
              </div>

              <div className="settings-toggle-list">
                <Toggle
                  label="Enable Maintenance Mode"
                  description="Store the maintenance mode preference. This setting does not currently block public access."
                  checked={settings.maintenanceMode}
                  disabled={!canUpdateSettings}
                  onChange={(value) =>
                    updateRootSetting("maintenanceMode", value)
                  }
                />
              </div>
            </section>

            {canUpdateSettings && (
              <div className="settings-save-footer">
                <span>Remember to save your changes.</span>

                <button type="submit" disabled={saving}>
                  <Save size={17} />
                  {saving ? "Saving..." : "Save Settings"}
                </button>
              </div>
            )}
          </form>
        </div>
      </main>
    </div>
  );
}

export default SystemSettings;
