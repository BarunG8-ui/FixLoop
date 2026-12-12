
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ShieldCheck,
  Users,
  Lock,
  RefreshCw,
  Search,
  CheckCircle,
  Crown,
  Save,
  RotateCcw,
  Power,
  Plus,
  Pencil,
} from "lucide-react";

import AdminSidebar from "../../components/admin/AdminSidebar";
import { useAuth } from "../../context/AuthContext";
import {
  getRolePermissions,
  createRole,
  updateRole,
  updateRolePermissions,
  updateRoleStatus,
} from "../../services/permissionService";

import "./RolesPermissions.css";
import { ADMIN_TERMINOLOGY } from "../../terminology";

function RolesPermissions() {
  const { logout } = useAuth();

  const [roles, setRoles] = useState([]);
  const [availablePermissions, setAvailablePermissions] = useState([]);
  const [selectedRole, setSelectedRole] = useState(null);
  const [draftPermissions, setDraftPermissions] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const [roleForm, setRoleForm] = useState({ name: "", label: "", description: "" });

  // LOAD ROLES
  const loadRoles = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getRolePermissions();

      if (!response.success) {
        throw new Error(
          response.message || "Unable to retrieve roles."
        );
      }

      const roleList = response.data?.roles || [];
      const permissionList =
        response.data?.availablePermissions || [];

      setRoles(roleList);
      setAvailablePermissions(permissionList);

      setSelectedRole((previous) => {
        if (
          previous &&
          roleList.some((role) => role.name === previous)
        ) {
          return previous;
        }

        return roleList[0]?.name || null;
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to retrieve role permissions."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  // ACTIVE ROLE
  const activeRole = useMemo(
    () => roles.find((role) => role.name === selectedRole),
    [roles, selectedRole]
  );

  // LOAD ROLE PERMISSIONS INTO DRAFT
  useEffect(() => {
    if (!activeRole) {
      setDraftPermissions([]);
      return;
    }

    if (activeRole.permissions?.includes("*")) {
      setDraftPermissions([...availablePermissions]);
    } else {
      setDraftPermissions([...(activeRole.permissions || [])]);
    }
  }, [activeRole, availablePermissions]);

  const isSuperAdmin =
    activeRole?.isSuperAdmin ||
    activeRole?.permissions?.includes("*");

  const filteredRoles = roles.filter((role) =>
    (role.label || role.name)
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  // GROUP PERMISSIONS
  const permissionGroups = useMemo(() => {
    return availablePermissions.reduce((groups, permission) => {
      const category = permission.split(":")[0];

      if (!groups[category]) {
        groups[category] = [];
      }

      groups[category].push(permission);
      return groups;
    }, {});
  }, [availablePermissions]);

  const originalPermissions = activeRole?.permissions || [];

  const hasChanges = useMemo(() => {
    if (!activeRole || isSuperAdmin) return false;

    const original = [...originalPermissions].sort();
    const current = [...draftPermissions].sort();

    return JSON.stringify(original) !== JSON.stringify(current);
  }, [
    activeRole,
    isSuperAdmin,
    originalPermissions,
    draftPermissions,
  ]);

  // LOGOUT
  const handleLogout = async () => {
    await logout();
    window.location.replace("/login");
  };

  const handleCreateRole = async (event) => {
    event.preventDefault();
    try {
      setSaving(true); setError(""); setSuccess("");
      const response = await createRole({ ...roleForm, permissions: [] });
      await loadRoles();
      setSelectedRole(response.data.role.name);
      setShowCreate(false);
      setRoleForm({ name: "", label: "", description: "" });
      setSuccess("Role created. Assign permissions below.");
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Unable to create role.");
    } finally { setSaving(false); }
  };

  const handleUpdateDetails = async (event) => {
    event.preventDefault();
    try {
      setSaving(true); setError("");
      await updateRole(activeRole._id, { label: roleForm.label, description: roleForm.description });
      await loadRoles(); setEditingDetails(false); setSuccess("Role details updated successfully.");
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Unable to update role details.");
    } finally { setSaving(false); }
  };

  // SELECT ROLE
  const handleRoleSelect = (roleName) => {
    setSelectedRole(roleName);
    setError("");
    setSuccess("");
  };

  // TOGGLE PERMISSION
  const handlePermissionToggle = (permission) => {
    setSuccess("");

    setDraftPermissions((previous) => {
      if (previous.includes(permission)) {
        return previous.filter((item) => item !== permission);
      }

      return [...previous, permission];
    });
  };

  // RESET PERMISSIONS
  const handleReset = () => {
    if (!activeRole) return;

    setDraftPermissions(
      activeRole.permissions?.includes("*")
        ? [...availablePermissions]
        : [...(activeRole.permissions || [])]
    );

    setSuccess("");
    setError("");
  };

  // SAVE PERMISSIONS
  const handleSave = async () => {
    if (!activeRole?._id) {
      setError("Role ID is missing. Cannot save permissions.");
      return;
    }

    if (isSuperAdmin) {
      setError("Super Admin permissions cannot be modified here.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await updateRolePermissions(
        activeRole._id,
        draftPermissions
      );

      if (!response.success) {
        throw new Error(
          response.message || "Unable to save permissions."
        );
      }

      await loadRoles();
      setSuccess("Role permissions updated successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to save role permissions."
      );
    } finally {
      setSaving(false);
    }
  };

  // ACTIVATE / DEACTIVATE ROLE
  const handleRoleStatusToggle = async () => {
    if (!activeRole?._id) {
      setError("Role ID is missing. Cannot update role status.");
      return;
    }

    if (activeRole.name === "admin") {
      setError("Super Admin role cannot be deactivated.");
      return;
    }

    const nextStatus = !activeRole.isActive;

    const action = nextStatus ? "activate" : "deactivate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} the ${activeRole.label || activeRole.name} role?`
    );

    if (!confirmed) return;

    try {
      setUpdatingStatus(true);
      setError("");
      setSuccess("");

      const response = await updateRoleStatus(
        activeRole._id,
        nextStatus
      );

      if (!response.success) {
        throw new Error(
          response.message || "Unable to update role status."
        );
      }

      await loadRoles();

      setSuccess(
        response.message ||
          `Role ${nextStatus ? "activated" : "deactivated"} successfully.`
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to update role status."
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="roles-page-layout">
      <AdminSidebar
        activePath="/admin/roles"
        onLogout={handleLogout}
      />

      <main className="roles-page-main">
        {/* HEADER */}
        <header className="roles-page-header">
          <div>
            <span className="roles-eyebrow">
              CAMPUS ADMINISTRATION
            </span>

            <h1>{ADMIN_TERMINOLOGY.roles}</h1>

            <p>
              Manage system roles and control access permissions.
            </p>
          </div>

          <button
            className="roles-refresh-button"
            onClick={loadRoles}
            disabled={loading || saving || updatingStatus}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
          <button className="roles-refresh-button" onClick={() => { setRoleForm({ name: "", label: "", description: "" }); setShowCreate(true); }}>
            <Plus size={16} /> Create Role
          </button>
        </header>

        {/* MESSAGES */}
        {error && (
          <div className="roles-error" role="alert">
            {error}
          </div>
        )}

        {success && (
          <div className="roles-success" role="status">
            {success}
          </div>
        )}

        {/* SUMMARY */}
        <section className="roles-summary">
          <article>
            <Users size={23} />
            <div>
              <span>Total Roles</span>
              <strong>{roles.length}</strong>
            </div>
          </article>

          <article>
            <Lock size={23} />
            <div>
              <span>Total Permissions</span>
              <strong>{availablePermissions.length}</strong>
            </div>
          </article>

          <article>
            <ShieldCheck size={23} />
            <div>
              <span>Super Admin Roles</span>
              <strong>
                {
                  roles.filter(
                    (role) =>
                      role.isSuperAdmin ||
                      role.permissions?.includes("*")
                  ).length
                }
              </strong>
            </div>
          </article>
        </section>

        {/* WORKSPACE */}
        <section className="roles-workspace">
          {/* ROLE LIST */}
          <div className="roles-list-panel">
            <div className="roles-panel-heading">
              <h2>Institutional Roles</h2>
              <span>{roles.length} roles</span>
            </div>

            <div className="roles-search">
              <Search size={17} />

              <input
                type="search"
                placeholder="Search roles..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
              />
            </div>

            {loading ? (
              <p className="roles-message">Loading roles...</p>
            ) : (
              <div className="roles-list">
                {filteredRoles.map((role) => (
                  <button
                    key={role._id || role.name}
                    type="button"
                    className={`role-list-item ${
                      selectedRole === role.name ? "selected" : ""
                    }`}
                    onClick={() => handleRoleSelect(role.name)}
                  >
                    <div className="role-list-icon">
                      {role.isSuperAdmin ||
                      role.permissions?.includes("*") ? (
                        <Crown size={19} />
                      ) : (
                        <ShieldCheck size={19} />
                      )}
                    </div>

                    <div className="role-list-info">
                      <strong>{role.label || role.name}</strong>

                      <span>
                        {role.permissionCount ??
                          role.permissions?.length ??
                          0}{" "}
                        permissions
                      </span>

                      <span
                        className={`role-status ${
                          role.isActive ? "active" : "inactive"
                        }`}
                      >
                        {role.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>

                    {(role.isSuperAdmin ||
                      role.permissions?.includes("*")) && (
                      <span className="super-admin-label">
                        Admin
                      </span>
                    )}
                  </button>
                ))}

                {filteredRoles.length === 0 && (
                  <p className="roles-message">
                    No matching roles found.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* ROLE DETAILS */}
          <div className="roles-details-panel">
            {loading ? (
              <p className="roles-message">
                Loading permissions...
              </p>
            ) : activeRole ? (
              <>
                {/* ROLE HEADER */}
                <div className="role-details-header">
                  <div>
                    <span className="roles-eyebrow">
                      ROLE DETAILS
                    </span>

                    <h2>
                      {activeRole.label || activeRole.name}
                    </h2>

                    <p>{activeRole.name}</p>

                    <span
                      className={`role-status ${
                        activeRole.isActive ? "active" : "inactive"
                      }`}
                    >
                      {activeRole.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <div className="role-header-actions">
                    {!activeRole.isSystem && <button type="button" className="roles-refresh-button" onClick={() => { setRoleForm({ name: activeRole.name, label: activeRole.label, description: activeRole.description || "" }); setEditingDetails(true); }}><Pencil size={15} /> Edit Details</button>}
                    {isSuperAdmin && (
                      <span className="super-admin-badge">
                        <Crown size={15} />
                        Super Admin
                      </span>
                    )}

                    {!isSuperAdmin && (
                      <button
                        type="button"
                        className={`role-status-button ${
                          activeRole.isActive
                            ? "deactivate"
                            : "activate"
                        }`}
                        onClick={handleRoleStatusToggle}
                        disabled={updatingStatus || saving}
                      >
                        <Power size={16} />

                        {updatingStatus
                          ? "Updating..."
                          : activeRole.isActive
                            ? "Deactivate Role"
                            : "Activate Role"}
                      </button>
                    )}
                  </div>
                </div>

                {/* PERMISSION SUMMARY */}
                <div className="role-permission-summary">
                  <div>
                    <strong>{draftPermissions.length}</strong>
                    <span>Selected permissions</span>
                  </div>

                  <div>
                    <strong>
                      {isSuperAdmin ? "Full access" : "Restricted"}
                    </strong>
                    <span>Access level</span>
                  </div>
                </div>

                {/* SUPER ADMIN NOTICE */}
                {isSuperAdmin && (
                  <div className="role-super-admin-notice">
                    <Crown size={18} />
                    <p>
                      This role has full system access. Its wildcard
                      permission cannot be modified from this editor.
                    </p>
                  </div>
                )}

                {/* INACTIVE NOTICE */}
                {!activeRole.isActive && (
                  <div className="role-super-admin-notice">
                    <Lock size={18} />
                    <p>
                      This role is inactive. Activate it before making
                      permission changes.
                    </p>
                  </div>
                )}

                {/* PERMISSION EDITOR HEADER */}
                <div className="permission-editor-heading">
                  <div>
                    <h3>Permission Catalogue</h3>
                    <p>
                      Select the permissions assigned to this role.
                    </p>
                  </div>

                  {!isSuperAdmin && (
                    <div className="permission-editor-actions">
                      <button
                        type="button"
                        onClick={handleReset}
                        disabled={
                          !hasChanges ||
                          saving ||
                          !activeRole.isActive
                        }
                      >
                        <RotateCcw size={15} />
                        Reset
                      </button>

                      <button
                        type="button"
                        onClick={handleSave}
                        disabled={
                          !hasChanges ||
                          saving ||
                          !activeRole.isActive
                        }
                      >
                        <Save size={15} />
                        {saving ? "Saving..." : "Save Changes"}
                      </button>
                    </div>
                  )}
                </div>

                {/* PERMISSION MATRIX */}
                <div className="permission-matrix">
                  {Object.entries(permissionGroups).map(
                    ([category, permissions]) => (
                      <div
                        className="permission-group"
                        key={category}
                      >
                        <h4>
                          {category.replace("_", " ").toUpperCase()}
                        </h4>

                        <div className="permission-items">
                          {permissions.map((permission) => {
                            const assigned =
                              draftPermissions.includes(permission);

                            return (
                              <label
                                className="permission-item permission-edit-item"
                                key={permission}
                              >
                                <div>
                                  <CheckCircle
                                    size={17}
                                    className={
                                      assigned
                                        ? "permission-allowed"
                                        : "permission-denied"
                                    }
                                  />

                                  <span>{permission}</span>
                                </div>

                                {isSuperAdmin ? (
                                  <span
                                    className={`permission-status ${
                                      assigned ? "allowed" : "denied"
                                    }`}
                                  >
                                    Full access
                                  </span>
                                ) : (
                                  <input
                                    type="checkbox"
                                    checked={assigned}
                                    disabled={
                                      saving ||
                                      !activeRole.isActive
                                    }
                                    onChange={() =>
                                      handlePermissionToggle(permission)
                                    }
                                    aria-label={`Grant ${permission}`}
                                  />
                                )}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )
                  )}
                </div>

                {/* SAVE FOOTER */}
                {!isSuperAdmin && (
                  <div className="permission-save-footer">
                    <span>
                      {!activeRole.isActive
                        ? "Activate this role to edit permissions."
                        : hasChanges
                          ? "You have unsaved permission changes."
                          : "All changes are saved."}
                    </span>

                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={
                        !hasChanges ||
                        saving ||
                        !activeRole.isActive
                      }
                    >
                      <Save size={16} />
                      {saving ? "Saving..." : "Save Permissions"}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <p className="roles-message">
                Select a role to inspect its permissions.
              </p>
            )}
          </div>
        </section>
      </main>
      {showCreate && <div className="role-dialog-backdrop"><form className="role-dialog" onSubmit={handleCreateRole}><h2>Create Role</h2><label>Role key<input required minLength="2" maxLength="40" pattern="[a-z][a-z0-9_]*" value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} placeholder="e.g. library_manager" /></label><label>Display name<input required maxLength="80" value={roleForm.label} onChange={(e) => setRoleForm({ ...roleForm, label: e.target.value })} /></label><label>Description<textarea maxLength="300" value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} /></label><div><button type="button" onClick={() => setShowCreate(false)}>Cancel</button><button type="submit" disabled={saving}>{saving ? "Creating…" : "Create role"}</button></div></form></div>}
      {editingDetails && activeRole && <div className="role-dialog-backdrop"><form className="role-dialog" onSubmit={handleUpdateDetails}><h2>Edit Role Details</h2><label>Role key<input readOnly value={activeRole.name} /></label><label>Display name<input required maxLength="80" value={roleForm.label} onChange={(e) => setRoleForm({ ...roleForm, label: e.target.value })} /></label><label>Description<textarea maxLength="300" value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} /></label><div><button type="button" onClick={() => setEditingDetails(false)}>Cancel</button><button type="submit" disabled={saving}>{saving ? "Saving…" : "Save details"}</button></div></form></div>}
    </div>
  );
}

export default RolesPermissions;
