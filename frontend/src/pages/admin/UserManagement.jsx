import { useCallback, useEffect, useState } from "react";
import {
  Search,
  RefreshCw,
  Users,
  ShieldCheck,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Plus,
  X,
} from "lucide-react";

import api, { getApiErrorMessage } from "../../services/api";
import AdminSidebar from "../../components/admin/AdminSidebar";
import { ADMIN_TERMINOLOGY } from "../../terminology";
import "./UserManagement.css";

const ROLES = [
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

function formatRole(role) {
  if (!role) return "Unknown";

  if (role === "admin" || role === "super_admin") {
    return "Super Admin";
  }

  if (role === "sqa_officer") {
    return "SQA Officer";
  }

  return role.replaceAll("_", " ").replace(/\b\w/g, (letter) =>
    letter.toUpperCase()
  );
}

function formatDate(date) {
  if (!date) return "Never";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 1,
    totalUsers: 0,
    limit: 20,
  });

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [actionUserId, setActionUserId] = useState(null);

  const [departments, setDepartments] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    institutionalId: "",
    phone: "",
    role: "student",
    department: "",
  });

  const [statistics, setStatistics] = useState(null);
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [accountActivity, setAccountActivity] = useState([]);
  const [detailForm, setDetailForm] = useState(null);
  const [savingDetails, setSavingDetails] = useState(false);
  const [notice, setNotice] = useState("");

  const fetchUsers = useCallback(
    async (showRefresh = false) => {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        const response = await api.get("/admin/users", {
          params: {
            page,
            limit: 20,
            search: search.trim() || undefined,
            role: roleFilter || undefined,
            status: statusFilter || undefined,
            department: departmentFilter || undefined,
          },
        });

        const result = response.data?.data;

        if (!response.data?.success || !Array.isArray(result?.users)) {
          throw new Error("Unexpected response from the users API.");
        }

        setUsers(result.users);
        setStatistics(result.statistics || null);

        setPagination(
          result.pagination || {
            currentPage: page,
            totalPages: 1,
            totalUsers: result.users.length,
            limit: 20,
          }
        );
      } catch (err) {
        console.error("Unable to load users:", err);

        setError(
          err.response?.data?.message ||
            err.message ||
            "Unable to retrieve users."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, search, roleFilter, statusFilter, departmentFilter]
  );

  useEffect(() => {
    api
      .get("/departments", {
        params: { limit: 100, status: "active" },
      })
      .then((response) =>
        setDepartments(response.data?.data?.departments || [])
      )
      .catch(() => setDepartments([]));
  }, []);

  async function createAccount(event) {
    event.preventDefault();
    setCreating(true);
    setFormError("");

    try {
      await api.post("/admin/users/invitations", {
        ...form,
        department: form.department || undefined,
      });

      setCreateOpen(false);

      setForm({
        firstName: "",
        lastName: "",
        email: "",
        institutionalId: "",
        phone: "",
        role: "student",
        department: "",
      });

      await fetchUsers(true);
    } catch (err) {
      setFormError(
        getApiErrorMessage(err, "Unable to create invitation.")
      );
    } finally {
      setCreating(false);
    }
  }

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  async function updateUserStatus(user) {
    const nextStatus =
      user.accountStatus === "active" ? "suspended" : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${nextStatus} ${user.firstName} ${user.lastName}?`
    );

    if (!confirmed) return;

    setActionUserId(user._id);
    setError("");

    try {
      await api.patch(`/admin/users/${user._id}/status`, {
        accountStatus: nextStatus,
      });

      await fetchUsers(true);
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Unable to update account status.")
      );
    } finally {
      setActionUserId(null);
    }
  }

  async function resendInvitation(user) {
    if (
      !window.confirm(
        `Resend the invitation to ${user.email}? The current invitation link will be replaced.`
      )
    ) {
      return;
    }

    setActionUserId(user._id);
    setError("");

    try {
      await api.post(`/admin/users/${user._id}/resend-invitation`);
      await fetchUsers(true);
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Unable to resend invitation.")
      );
    } finally {
      setActionUserId(null);
    }
  }

  async function resendStudentVerification(user) {
    setActionUserId(user._id); setError("");
    try { await api.post(`/admin/users/${user._id}/resend-verification`); await fetchUsers(true); }
    catch (err) { setError(getApiErrorMessage(err, "Unable to resend verification email.")); }
    finally { setActionUserId(null); }
  }

  async function viewAccount(user) {
    setSelectedAccount(user);

    setDetailForm({
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      institutionalId: user.institutionalId || "",
      phone: user.phone || "",
      department: user.department?._id || "",
    });

    try {
      const response = await api.get(
        `/admin/users/${user._id}/activity`,
        {
          params: { limit: 20 },
        }
      );

      setAccountActivity(
        response.data?.data?.activity || []
      );
    } catch {
      setAccountActivity([]);
    }
  }

  async function saveAccountDetails(event) {
    event.preventDefault();

    if (!selectedAccount) return;

    setSavingDetails(true);
    setError("");

    try {
      await api.patch(`/admin/users/${selectedAccount._id}`, {
        ...detailForm,
        department: detailForm.department || null,
      });

      await fetchUsers(true);

      await viewAccount({
        ...selectedAccount,
        ...detailForm,
        department:
          departments.find(
            (item) => item._id === detailForm.department
          ) || null,
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to update account details."
      );
    } finally {
      setSavingDetails(false);
    }
  }

  async function sendPasswordReset(user) {
    if (!window.confirm(`Send a one-time password reset link to ${user.email}?`)) return;
    setActionUserId(user._id); setError(""); setNotice("");
    try {
      const response = await api.post(`/admin/users/${user._id}/password-reset`);
      setNotice(response.data?.message || "Password reset link sent.");
      const refreshed = await api.get(`/admin/users/${user._id}`);
      setSelectedAccount(refreshed.data?.data?.user || user);
      await fetchUsers(true);
    } catch (err) { setError(getApiErrorMessage(err, "Unable to send password reset link.")); }
    finally { setActionUserId(null); }
  }

  async function updateUserRole(user, nextRole) {
    if (!nextRole || user.roles.includes(nextRole)) return;

    const confirmed = window.confirm(
      `Change ${user.firstName} ${user.lastName}'s roles to ${formatRole(nextRole)}?`
    );

    if (!confirmed) return;

    setActionUserId(user._id);
    setError("");

    try {
      await api.patch(`/admin/users/${user._id}/roles`, {
        roles: [nextRole],
      });

      await fetchUsers(true);
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Unable to update user role.")
      );
    } finally {
      setActionUserId(null);
    }
  }

  const statusCounts = statistics?.statuses || {};

  const currentUserId = (() => {
    try {
      return JSON.parse(
        localStorage.getItem("fixloop_user") || "null"
      )?._id;
    } catch {
      return null;
    }
  })();

  return (
    <div className="user-management-layout">
      <AdminSidebar activePath="/admin/users" />

      <main className="user-management-main">
        <header className="user-management-header">
          <div>
            <span className="user-management-eyebrow">
              CAMPUS ADMINISTRATION
            </span>

            <h1>{ADMIN_TERMINOLOGY.users}</h1>

            <p>
              Manage campus members, account access and user roles.
            </p>
          </div>

          <button
            className="um-refresh-button"
            onClick={() => fetchUsers(true)}
            disabled={refreshing || loading}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "um-spinning" : ""}
            />
            Refresh
          </button>

          <button
            className="um-create-button"
            onClick={() => {
              setFormError("");
              setCreateOpen(true);
            }}
          >
            <Plus size={17} />
            Create institutional account
          </button>
        </header>

        {error && (
          <div className="um-error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}
        {notice && <div className="um-success" role="status">{notice}</div>}

        <section className="um-stat-grid">
          <article className="um-stat-card">
            <div className="um-stat-icon">
              <Users size={20} />
            </div>
            <span>Total registered users</span>
            <strong>{statistics?.total ?? "—"}</strong>
          </article>

          <article className="um-stat-card">
            <div className="um-stat-icon">
              <UserCheck size={20} />
            </div>
            <span>Active users</span>
            <strong>{statusCounts.active ?? "—"}</strong>
          </article>

          <article className="um-stat-card">
            <div className="um-stat-icon">
              <Users size={20} />
            </div>
            <span>Pending invitations</span>
            <strong>{statusCounts.pending ?? "—"}</strong>
          </article>

          <article className="um-stat-card">
            <div className="um-stat-icon">
              <ShieldCheck size={20} />
            </div>
            <span>Suspended accounts</span>
            <strong>{statusCounts.suspended ?? "—"}</strong>
          </article>
        </section>

        {statistics?.roleDistribution?.length > 0 && (
          <section
            className="um-role-distribution"
            aria-label="Role distribution"
          >
            <strong>Role distribution</strong>

            {statistics.roleDistribution.map(({ role, count }) => (
              <span key={role}>
                {formatRole(role)}
                <b>{count}</b>
              </span>
            ))}
          </section>
        )}

        <section className="um-content-card">
          <div className="um-content-heading">
            <div>
              <h2>Institutional User Accounts</h2>
              <p>
                Registered users retrieved from the FixLoop database.
              </p>
            </div>

            <span className="um-record-count">
              {pagination.totalUsers} records
            </span>
          </div>

          <div className="um-filters">
            <div className="um-search">
              <Search size={18} />

              <input
                type="search"
                placeholder="Search name or email..."
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
              />
            </div>

            <select
              value={roleFilter}
              onChange={(event) => {
                setPage(1);
                setRoleFilter(event.target.value);
              }}
              aria-label="Filter by role"
            >
              <option value="">All roles</option>

              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {formatRole(role)}
                </option>
              ))}
            </select>

            <select
              value={departmentFilter}
              onChange={(event) => {
                setPage(1);
                setDepartmentFilter(event.target.value);
              }}
              aria-label="Filter by department"
            >
              <option value="">All departments</option>

              {departments.map((department) => (
                <option
                  key={department._id}
                  value={department._id}
                >
                  {department.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(event) => {
                setPage(1);
                setStatusFilter(event.target.value);
              }}
              aria-label="Filter by account status"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>

          <div className="um-table-wrapper">
            <table className="um-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last Login</th>
                  <th>Joined</th>
                  <th>Change Role</th>
                  <th>Account Action</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" className="um-empty">
                      Loading users...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="um-empty">
                      No users match your search.
                    </td>
                  </tr>
                ) : (
                  users.map((user) => (
                    <tr key={user._id}>
                      <td>
                        <div className="um-user-cell">
                          <div className="um-avatar">
                            {user.firstName?.charAt(0)}
                            {user.lastName?.charAt(0)}
                          </div>

                          <div>
                            <button
                              className="um-account-link"
                              type="button"
                              onClick={() => viewAccount(user)}
                            >
                              {user.firstName} {user.lastName}
                            </button>

                            <span>{user.email}</span>

                            {user.institutionalId && (
                              <span>
                                ID · {user.institutionalId}
                              </span>
                            )}

                            {user.department?.name && (
                              <span>{user.department.name}</span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="um-role-list">
                          {(user.roles || []).map((role) => (
                            <span
                              className="um-role-tag"
                              key={role}
                            >
                              {formatRole(role)}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td>
                        <span
                          className={`um-status um-status-${user.accountStatus}`}
                        >
                          {formatRole(user.accountStatus || "unknown")}
                        </span>
                      </td>

                      <td>{formatDate(user.lastLoginAt)}</td>
                      <td>{formatDate(user.createdAt)}</td>

                      <td>
                        <select
                          className="um-role-select"
                          value=""
                          disabled={
                            actionUserId === user._id ||
                            user._id === currentUserId
                          }
                          onChange={(event) =>
                            updateUserRole(user, event.target.value)
                          }
                          aria-label={`Change role for ${user.firstName}`}
                        >
                          <option value="">Change role</option>

                          {ROLES.filter(
                            (role) => !user.roles?.includes(role)
                          ).map((role) => (
                            <option key={role} value={role}>
                              {formatRole(role)}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td>
                        {user.accountStatus === "pending" ? (
                          user.roles?.includes("student") ? user.emailVerified ? <button className="um-action-button um-activate-button" disabled={actionUserId === user._id} onClick={() => updateUserStatus(user)}>{actionUserId === user._id ? "Approving…" : "Approve student"}</button> : <button className="um-action-button" disabled={actionUserId === user._id} onClick={() => resendStudentVerification(user)}>{actionUserId === user._id ? "Sending…" : "Resend verification"}</button> : <button
                            className="um-action-button"
                            disabled={actionUserId === user._id}
                            onClick={() => resendInvitation(user)}
                          >
                            {actionUserId === user._id ? "Sending…" : "Resend invite"}
                          </button>
                        ) : (
                          <button
                            className={`um-action-button ${
                              user.accountStatus === "active"
                                ? "um-suspend-button"
                                : "um-activate-button"
                            }`}
                            disabled={
                              actionUserId === user._id ||
                              user._id === currentUserId
                            }
                            onClick={() => updateUserStatus(user)}
                          >
                            {actionUserId === user._id
                              ? "Updating..."
                              : user.accountStatus === "active"
                                ? "Suspend"
                                : "Activate"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <footer className="um-pagination">
            <span>
              Page {pagination.currentPage} of {pagination.totalPages}
            </span>

            <div>
              <button
                disabled={page <= 1 || loading}
                onClick={() =>
                  setPage((current) => current - 1)
                }
                aria-label="Previous page"
              >
                <ChevronLeft size={17} />
              </button>

              <button
                disabled={
                  page >= pagination.totalPages || loading
                }
                onClick={() =>
                  setPage((current) => current + 1)
                }
                aria-label="Next page"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </footer>
        </section>

        <footer className="um-page-footer">
          FixLoop Campus Management Platform · User Administration
        </footer>
      </main>

      {selectedAccount && detailForm && (
        <div
          className="um-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedAccount(null);
            }
          }}
        >
          <section
            className="um-modal um-account-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="um-account-title"
          >
            <header>
              <div>
                <span>INSTITUTIONAL ACCOUNT</span>
                <h2 id="um-account-title">
                  {selectedAccount.firstName}{" "}
                  {selectedAccount.lastName}
                </h2>
                <p>{selectedAccount.email}</p>
              </div>

              <button
                type="button"
                aria-label="Close account details"
                onClick={() => setSelectedAccount(null)}
              >
                <X size={19} />
              </button>
            </header>

            <div className="um-account-security-summary">
              <span>Password change required: <strong>{selectedAccount.mustChangePassword ? "Yes" : "No"}</strong></span>
              <span>Last password change: <strong>{selectedAccount.passwordChangedAt ? formatDate(selectedAccount.passwordChangedAt) : "Not recorded"}</strong></span>
              <span>Last login: <strong>{selectedAccount.lastLoginAt ? formatDate(selectedAccount.lastLoginAt) : "No login recorded"}</strong></span>
            </div>

            <form onSubmit={saveAccountDetails}>
              <div className="um-form-grid">
                {[
                  ["firstName", "First name"],
                  ["lastName", "Last name"],
                  ["institutionalId", "Institutional ID"],
                  ["phone", "Phone number"],
                ].map(([field, label]) => (
                  <label key={field}>
                    {label}

                    <input
                      value={detailForm[field]}
                      onChange={(event) =>
                        setDetailForm({
                          ...detailForm,
                          [field]: event.target.value,
                        })
                      }
                    />
                  </label>
                ))}

                <label>
                  Department

                  <select
                    value={detailForm.department}
                    onChange={(event) =>
                      setDetailForm({
                        ...detailForm,
                        department: event.target.value,
                      })
                    }
                  >
                    <option value="">No department</option>

                    {departments.map((department) => (
                      <option
                        key={department._id}
                        value={department._id}
                      >
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <footer>
                <span
                  className={`um-status um-status-${selectedAccount.accountStatus}`}
                >
                  {formatRole(selectedAccount.accountStatus)}
                </span>

                <button
                  className="um-create-button"
                  type="button"
                  onClick={() => sendPasswordReset(selectedAccount)}
                  disabled={actionUserId === selectedAccount._id}
                >
                  {actionUserId === selectedAccount._id ? "Sending…" : "Send password reset"}
                </button>

                <button
                  className="um-create-button"
                  disabled={savingDetails}
                >
                  {savingDetails
                    ? "Saving…"
                    : "Save account details"}
                </button>
              </footer>
            </form>

            <section className="um-activity">
              <h3>Recent account activity</h3>

              {accountActivity.length ? (
                accountActivity.map((entry) => (
                  <article key={entry._id}>
                    <strong>{formatRole(entry.action)}</strong>
                    <span>{entry.description}</span>
                    <time>{formatDate(entry.createdAt)}</time>
                  </article>
                ))
              ) : (
                <p>No recorded account activity.</p>
              )}
            </section>
          </section>
        </div>
      )}

      {createOpen && (
        <div
          className="um-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setCreateOpen(false);
            }
          }}
        >
          <section
            className="um-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="um-create-title"
          >
            <header>
              <div>
                <span>USER ADMINISTRATION</span>
                <h2 id="um-create-title">
                  Create institutional account
                </h2>
              </div>

              <button
                type="button"
                aria-label="Close"
                onClick={() => setCreateOpen(false)}
              >
                <X size={19} />
              </button>
            </header>

            <p>
              An invitation will be emailed. The account stays pending
              until the recipient sets a password.
            </p>

            <form onSubmit={createAccount}>
              <div className="um-form-grid">
                {[
                  ["firstName", "First name", "text"],
                  ["lastName", "Last name", "text"],
                  ["email", "Institutional email", "email"],
                  ["institutionalId", "Institutional ID", "text"],
                  ["phone", "Phone number", "tel"],
                ].map(([field, label, type]) => (
                  <label key={field}>
                    {label}

                    <input
                      type={type}
                      required={
                        field !== "institutionalId" &&
                        field !== "phone"
                      }
                      value={form[field]}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          [field]: event.target.value,
                        })
                      }
                    />
                  </label>
                ))}

                <label>
                  Institutional role

                  <select
                    value={form.role}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        role: event.target.value,
                      })
                    }
                  >
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {formatRole(role)}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Academic department

                  <select
                    value={form.department}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        department: event.target.value,
                      })
                    }
                  >
                    <option value="">No department</option>

                    {departments.map((department) => (
                      <option
                        key={department._id}
                        value={department._id}
                      >
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {formError && (
                <div className="um-error" role="alert">
                  {formError}
                </div>
              )}

              <footer>
                <button
                  type="button"
                  className="um-cancel-button"
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="um-create-button"
                  disabled={creating}
                >
                  {creating
                    ? "Sending invitation…"
                    : "Create and invite"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
