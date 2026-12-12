
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminSidebar from "../../components/admin/AdminSidebar";
import api from "../../services/api";
import {
  getStaff,
  createStaff,
  updateStaff,
  updateStaffStatus,
} from "../../services/staffService";
import "./StaffManagement.css";
import { ADMIN_TERMINOLOGY } from "../../terminology";
import { useAuth } from "../../context/AuthContext";

const ROLES = [
  { value: "teacher", label: "Teacher" },
  { value: "staff", label: "Staff" },
  { value: "principal", label: "Principal" },
  { value: "department_head", label: "Department Head" },
];

const STATUSES = ["active", "pending", "suspended", "disabled"];

const emptyForm = {
  firstName: "",
  lastName: "",
  email: "",
  password: "",
  phone: "",
  role: "teacher",
  department: "",
  accountStatus: "active",
};

function getErrorMessage(error) {
  return (
    error?.response?.data?.message ||
    error?.message ||
    "Something went wrong. Please try again."
  );
}

function StaffManagement() {
  const { logout } = useAuth();
  const [staff, setStaff] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [statistics, setStatistics] = useState({
    total: 0,
    active: 0,
    inactive: 0,
  });

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const loadDepartments = useCallback(async () => {
    try {
      const response = await api.get("/departments", {
        params: { limit: 100 },
      });

      const payload = response.data?.data;
      const list = Array.isArray(payload)
        ? payload
        : payload?.departments || payload?.items || [];

      setDepartments(list);
    } catch (err) {
      console.error("Failed to load departments:", err);
    }
  }, []);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await getStaff({
        page: pagination.page,
        limit: pagination.limit,
        search,
        role: roleFilter,
        status: statusFilter,
        department: departmentFilter,
      });

      setStaff(result.data?.staff || []);
      setStatistics(
        result.data?.statistics || {
          total: 0,
          active: 0,
          inactive: 0,
        }
      );
      setPagination((previous) => ({
        ...previous,
        ...(result.data?.pagination || {}),
      }));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [
    pagination.page,
    pagination.limit,
    search,
    roleFilter,
    statusFilter,
    departmentFilter,
  ]);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadStaff();
    }, 250);

    return () => clearTimeout(timer);
  }, [loadStaff]);

  const openCreateModal = () => {
    setEditingStaff(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (person) => {
    setEditingStaff(person);
    setForm({
      firstName: person.firstName || "",
      lastName: person.lastName || "",
      email: person.email || "",
      password: "",
      phone: person.phone || "",
      role: person.roles?.[0] || "teacher",
      department: person.department?._id || "",
      accountStatus: person.accountStatus || "active",
    });
    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingStaff(null);
    setForm(emptyForm);
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim()) {
      setError("Please complete all required fields.");
      return;
    }

    if (!editingStaff && form.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    const payload = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      role: form.role,
      department: form.department || null,
      accountStatus: form.accountStatus,
    };

    if (!editingStaff) {
      payload.password = form.password;
    }

    setSaving(true);

    try {
      if (editingStaff) {
        await updateStaff(editingStaff._id, payload);
        setSuccess("Staff member updated successfully.");
      } else {
        await createStaff(payload);
        setSuccess("Staff account created successfully.");
      }

      setModalOpen(false);
      setEditingStaff(null);
      setForm(emptyForm);
      await loadStaff();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (person, accountStatus) => {
    const confirmed = window.confirm(
      `Change ${person.firstName}'s account status to ${accountStatus}?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await updateStaffStatus(person._id, accountStatus);
      setSuccess("Account status updated successfully.");
      await loadStaff();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const visibleRange = useMemo(() => {
    if (!pagination.total) return "0";
    const start = (pagination.page - 1) * pagination.limit + 1;
    const end = Math.min(pagination.page * pagination.limit, pagination.total);
    return `${start}–${end} of ${pagination.total}`;
  }, [pagination]);

  const formatRole = (role) =>
    ROLES.find((item) => item.value === role)?.label || role || "—";

  const formatStatus = (status) =>
    status ? status.charAt(0).toUpperCase() + status.slice(1) : "—";

  const handleLogout = async () => {
    await logout();
    window.location.href = "/login";
  };

  return (
    <div className="staff-page">
      <AdminSidebar activePath="/admin/staff" onLogout={handleLogout} />

      <main className="staff-main">
        <header className="staff-header">
          <div>
            <span className="staff-eyebrow">ADMINISTRATION</span>
            <h1>{ADMIN_TERMINOLOGY.directory}</h1>
            <p>Manage employees, faculty members, roles and departments.</p>
          </div>

          <button className="staff-primary-btn" onClick={openCreateModal}>
            <span>＋</span> Add Staff Member
          </button>
        </header>

        {error && !modalOpen && (
          <div className="staff-alert staff-alert-error">{error}</div>
        )}
        {success && (
          <div className="staff-alert staff-alert-success">{success}</div>
        )}

        <section className="staff-stats">
          <article className="staff-stat-card">
            <div className="staff-stat-icon">♙</div>
            <div>
              <span>Total Staff</span>
              <strong>{statistics.total}</strong>
            </div>
          </article>

          <article className="staff-stat-card">
            <div className="staff-stat-icon staff-green">✓</div>
            <div>
              <span>Active Members</span>
              <strong>{statistics.active}</strong>
            </div>
          </article>

          <article className="staff-stat-card">
            <div className="staff-stat-icon staff-orange">◷</div>
            <div>
              <span>Inactive / Pending</span>
              <strong>{statistics.inactive}</strong>
            </div>
          </article>
        </section>

        <section className="staff-directory">
          <div className="staff-directory-heading">
            <div>
              <h2>Faculty and Staff Directory</h2>
              <p>Search and manage registered employees.</p>
            </div>
            <span className="staff-count">{pagination.total} records</span>
          </div>

          <div className="staff-filters">
            <input
              type="search"
              placeholder="Search name, email or phone..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
            />

            <select
              value={roleFilter}
              onChange={(event) => {
                setRoleFilter(event.target.value);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
            >
              <option value="">All Roles</option>
              {ROLES.map((role) => (
                <option key={role.value} value={role.value}>
                  {role.label}
                </option>
              ))}
            </select>

            <select
              value={departmentFilter}
              onChange={(event) => {
                setDepartmentFilter(event.target.value);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
            >
              <option value="">All Departments</option>
              {departments.map((department) => (
                <option key={department._id} value={department._id}>
                  {department.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
            >
              <option value="">All Statuses</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {formatStatus(status)}
                </option>
              ))}
            </select>
          </div>

          <div className="staff-table-wrap">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>EMPLOYEE</th>
                  <th>ROLE</th>
                  <th>DEPARTMENT</th>
                  <th>CONTACT</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" className="staff-empty">
                      Loading staff records...
                    </td>
                  </tr>
                ) : staff.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="staff-empty">
                      No staff members found. Add your first staff member.
                    </td>
                  </tr>
                ) : (
                  staff.map((person) => (
                    <tr key={person._id}>
                      <td>
                        <div className="staff-person">
                          <div className="staff-avatar">
                            {(person.firstName?.[0] || "").toUpperCase()}
                            {(person.lastName?.[0] || "").toUpperCase()}
                          </div>
                          <div>
                            <strong>
                              {person.firstName} {person.lastName}
                            </strong>
                            <small>{person.email}</small>
                          </div>
                        </div>
                      </td>

                      <td>{formatRole(person.roles?.[0])}</td>

                      <td>
                        {person.department?.name || "Not assigned"}
                        {person.department?.code && (
                          <small className="staff-dept-code">
                            {person.department.code}
                          </small>
                        )}
                      </td>

                      <td>{person.phone || "—"}</td>

                      <td>
                        <span
                          className={`staff-status status-${person.accountStatus}`}
                        >
                          {formatStatus(person.accountStatus)}
                        </span>
                      </td>

                      <td>
                        <div className="staff-actions">
                          <button
                            className="staff-edit-btn"
                            onClick={() => openEditModal(person)}
                          >
                            Edit
                          </button>

                          <select
                            aria-label={`Change status for ${person.firstName}`}
                            value={person.accountStatus}
                            onChange={(event) =>
                              handleStatusChange(person, event.target.value)
                            }
                          >
                            {STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {formatStatus(status)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="staff-pagination">
            <span>Showing {visibleRange}</span>
            <div>
              <button
                disabled={pagination.page <= 1 || loading}
                onClick={() =>
                  setPagination((p) => ({ ...p, page: p.page - 1 }))
                }
              >
                Previous
              </button>
              <strong>
                Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
              </strong>
              <button
                disabled={
                  pagination.page >= pagination.totalPages || loading
                }
                onClick={() =>
                  setPagination((p) => ({ ...p, page: p.page + 1 }))
                }
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </main>

      {modalOpen && (
        <div className="staff-modal-backdrop" onMouseDown={closeModal}>
          <section
            className="staff-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="staff-modal-heading">
              <div>
                <span className="staff-eyebrow">STAFF MANAGEMENT</span>
                <h2 id="staff-modal-title">
                  {editingStaff ? "Edit Staff Member" : "Add Staff Member"}
                </h2>
                <p>
                  {editingStaff
                    ? "Update employee information."
                    : "Create a new staff or faculty account."}
                </p>
              </div>
              <button
                type="button"
                className="staff-close-btn"
                onClick={closeModal}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {error && (
              <div className="staff-alert staff-alert-error">{error}</div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="staff-form-grid">
                <label>
                  First Name *
                  <input
                    name="firstName"
                    value={form.firstName}
                    onChange={handleChange}
                    required
                  />
                </label>

                <label>
                  Last Name *
                  <input
                    name="lastName"
                    value={form.lastName}
                    onChange={handleChange}
                    required
                  />
                </label>

                <label className="staff-full">
                  Email Address *
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    required
                  />
                </label>

                {!editingStaff && (
                  <label className="staff-full">
                    Initial Password *
                    <input
                      name="password"
                      type="password"
                      value={form.password}
                      onChange={handleChange}
                      minLength={8}
                      autoComplete="new-password"
                      required
                    />
                    <small>Minimum 8 characters.</small>
                  </label>
                )}

                <label>
                  Phone Number
                  <input
                    name="phone"
                    value={form.phone}
                    onChange={handleChange}
                  />
                </label>

                <label>
                  Role *
                  <select
                    name="role"
                    value={form.role}
                    onChange={handleChange}
                    required
                  >
                    {ROLES.map((role) => (
                      <option key={role.value} value={role.value}>
                        {role.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Department
                  <select
                    name="department"
                    value={form.department}
                    onChange={handleChange}
                  >
                    <option value="">Not assigned</option>
                    {departments.map((department) => (
                      <option key={department._id} value={department._id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Account Status
                  <select
                    name="accountStatus"
                    value={form.accountStatus}
                    onChange={handleChange}
                  >
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {formatStatus(status)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="staff-modal-footer">
                <button
                  type="button"
                  className="staff-cancel-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="staff-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingStaff
                      ? "Save Changes"
                      : "Create Staff Account"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default StaffManagement;
