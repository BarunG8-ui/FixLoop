
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import AdminSidebar from "../../components/admin/AdminSidebar";

import {
  getDepartments,
  getEligibleDepartmentHeads,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  getDepartmentStaff,
} from "../../services/departmentService";

import "./Departments.css";
import { ADMIN_TERMINOLOGY } from "../../terminology";

const emptyForm = {
  name: "",
  code: "",
  description: "",
  status: "active",
  head: "",
};

export default function Departments() {
  const { user, logout } = useAuth();

  const [departments, setDepartments] = useState([]);
  const [eligibleHeads, setEligibleHeads] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState(emptyForm);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [staffDepartment, setStaffDepartment] = useState(null);
  const [departmentStaff, setDepartmentStaff] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);

  // Load departments
  const loadDepartments = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = { page, limit: 10 };

      if (search.trim()) params.search = search.trim();

      if (statusFilter !== "all") {
        params.status = statusFilter;
      }

      const result = await getDepartments(params);

      if (!result.success) {
        throw new Error(result.message || "Unable to load departments.");
      }

      setDepartments(result.data?.departments || []);
      setTotal(result.data?.pagination?.total || 0);
      setPageCount(result.data?.pagination?.totalPages || 1);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to load departments."
      );
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => { setPage(1); }, [search, statusFilter]);

  const viewStaff = async (department) => {
    setStaffDepartment(department);
    setStaffLoading(true);
    try {
      const result = await getDepartmentStaff(department._id);
      setDepartmentStaff(result.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load department staff.");
      setStaffDepartment(null);
    } finally { setStaffLoading(false); }
  };

  // Load eligible department heads
  const loadEligibleHeads = useCallback(async () => {
    try {
      const result = await getEligibleDepartmentHeads();

      if (result.success) {
        setEligibleHeads(result.data || []);
      }
    } catch (err) {
      console.error("Unable to load department heads:", err);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(loadDepartments, 300);
    return () => clearTimeout(timer);
  }, [loadDepartments]);

  useEffect(() => {
    loadEligibleHeads();
  }, [loadEligibleHeads]);

  // Create department
  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setShowForm(true);
    loadEligibleHeads();
  };

  // Edit department
  const openEdit = (department) => {
    setEditingId(department._id);

    setForm({
      name: department.name || "",
      code: department.code || "",
      description: department.description || "",
      status: department.status || "active",
      head: department.head?._id || "",
    });

    setError("");
    setShowForm(true);
    loadEligibleHeads();
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  // Submit create/update
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.name.trim() || !form.code.trim()) {
      setError("Department name and code are required.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        description: form.description.trim(),
        status: form.status,
        head: form.head || null,
      };

      if (editingId) {
        await updateDepartment(editingId, payload);
        setSuccess("Department updated successfully.");
      } else {
        await createDepartment(payload);
        setSuccess("Department created successfully.");
      }

      closeForm();

      await Promise.all([
        loadDepartments(),
        loadEligibleHeads(),
      ]);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to save department."
      );
    } finally {
      setSaving(false);
    }
  };

  // Delete department
  const handleDelete = async (department) => {
    const confirmed = window.confirm(
      `Delete "${department.name}"? This cannot be undone.`
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      await deleteDepartment(department._id);

      setSuccess("Department deleted successfully.");
      await loadDepartments();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to delete department."
      );
    }
  };

  // Activate/deactivate
  const toggleStatus = async (department) => {
    const status =
      department.status === "active" ? "inactive" : "active";

    try {
      setError("");
      setSuccess("");

      await updateDepartment(department._id, { status });

      setSuccess(`Department marked ${status}.`);
      await loadDepartments();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to update department."
      );
    }
  };

  const activeCount = departments.filter(
    (item) => item.status === "active"
  ).length;

  const inactiveCount = departments.filter(
    (item) => item.status === "inactive"
  ).length;

  const handleLogout = async () => {
    await logout();
    window.location.replace("/login");
  };

  return (
    <div className="departments-layout">
      <AdminSidebar
        activePath="/admin/departments"
        onLogout={handleLogout}
      />

      <main className="departments-main">
        <header className="departments-header">
          <div>
            <span className="departments-eyebrow">
              CAMPUS ADMINISTRATION
            </span>

            <h1>{ADMIN_TERMINOLOGY.departments}</h1>

            <p>
              Manage academic and administrative departments.
            </p>
          </div>

          <div className="departments-user">
            <strong>
              {user?.firstName || "Admin"} {user?.lastName || ""}
            </strong>

            <span>Administrator</span>
          </div>
        </header>

        {error && (
          <div className="departments-message error">
            {error}
            <button onClick={() => setError("")}>×</button>
          </div>
        )}

        {success && (
          <div className="departments-message success">
            {success}
            <button onClick={() => setSuccess("")}>×</button>
          </div>
        )}

        <section className="departments-stats">
          <article>
            <span>Total Departments</span>
            <strong>{total}</strong>
          </article>

          <article>
            <span>Active Departments</span>
            <strong>{activeCount}</strong>
          </article>

          <article>
            <span>Inactive Departments</span>
            <strong>{inactiveCount}</strong>
          </article>
        </section>

        <section className="departments-panel">
          <div className="departments-panel-heading">
            <div>
              <h2>Academic Department Directory</h2>
              <p>
                View, create, update and manage departments.
              </p>
            </div>

            <button
              className="departments-primary"
              onClick={openCreate}
            >
              + Add Department
            </button>
          </div>

          <div className="departments-toolbar">
            <input
              type="search"
              placeholder="Search by department name or code..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>

            <button
              onClick={loadDepartments}
              disabled={loading}
            >
              ↻ Refresh
            </button>
          </div>

          <div className="departments-table-wrap">
            <table className="departments-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Code</th>
                  <th>Description</th>
                  <th>Department Head</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" className="departments-empty">
                      Loading departments...
                    </td>
                  </tr>
                ) : departments.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="departments-empty">
                      No departments found. Click Add Department to create one.
                    </td>
                  </tr>
                ) : (
                  departments.map((department) => (
                    <tr key={department._id}>
                      <td>
                        <strong>{department.name}</strong>
                      </td>

                      <td>
                        <span className="departments-code">
                          {department.code}
                        </span>
                      </td>

                      <td>{department.description || "—"}</td>

                      <td>
                        {department.head ? (
                          <div className="department-head-info">
                            <strong>
                              {department.head.firstName}{" "}
                              {department.head.lastName}
                            </strong>

                            <small>{department.head.email}</small>
                          </div>
                        ) : (
                          "Not assigned"
                        )}
                      </td>

                      <td>
                        <span
                          className={`departments-status ${department.status}`}
                        >
                          {department.status}
                        </span>
                      </td>

                      <td>
                        <div className="departments-actions">
                          <button
                            onClick={() => openEdit(department)}
                          >
                            Edit
                          </button>
                          <button onClick={() => viewStaff(department)}>Staff</button>

                          <button
                            onClick={() => toggleStatus(department)}
                          >
                            {department.status === "active"
                              ? "Deactivate"
                              : "Activate"}
                          </button>

                          <button
                            className="departments-delete"
                            onClick={() => handleDelete(department)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="departments-footer">
            <span>Showing {departments.length} of {total} departments</span>
            <div className="departments-pagination">
              <button disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
              <span>Page {page} of {pageCount}</span>
              <button disabled={loading || page >= pageCount} onClick={() => setPage((value) => value + 1)}>Next</button>
            </div>
          </div>
        </section>

        {showForm && (
          <div className="departments-overlay">
            <section className="departments-modal">
              <div className="departments-modal-heading">
                <div>
                  <h2>
                    {editingId ? "Edit Department" : "Create Department"}
                  </h2>

                  <p>Enter the department details.</p>
                </div>

                <button type="button" onClick={closeForm}>
                  ×
                </button>
              </div>

              <form onSubmit={handleSubmit}>
                <label>
                  Department Name *
                  <input
                    value={form.name}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        name: event.target.value,
                      })
                    }
                    placeholder="e.g. Computer Science and Engineering"
                    maxLength={100}
                    required
                  />
                </label>

                <label>
                  Department Code *
                  <input
                    value={form.code}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        code: event.target.value.toUpperCase(),
                      })
                    }
                    placeholder="e.g. CSE"
                    maxLength={20}
                    required
                  />
                </label>

                <label>
                  Description
                  <textarea
                    value={form.description}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        description: event.target.value,
                      })
                    }
                    placeholder="Department description"
                    maxLength={500}
                    rows={4}
                  />
                </label>

                <label>
                  Department Head
                  <select
                    value={form.head}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        head: event.target.value,
                      })
                    }
                  >
                    <option value="">Not assigned</option>

                    {eligibleHeads.map((head) => {
                      const assignedElsewhere =
                        head.assigned &&
                        head._id !== form.head;

                      return (
                        <option
                          key={head._id}
                          value={head._id}
                          disabled={assignedElsewhere}
                        >
                          {head.firstName} {head.lastName}
                          {assignedElsewhere
                            ? " (Already assigned)"
                            : ""}
                        </option>
                      );
                    })}
                  </select>
                </label>

                {eligibleHeads.length === 0 && (
                  <p className="department-head-hint">
                    No active users with the department_head role found.
                    Create or update a user with this role first.
                  </p>
                )}

                <label>
                  Status
                  <select
                    value={form.status}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        status: event.target.value,
                      })
                    }
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>

                <div className="departments-modal-actions">
                  <button
                    type="button"
                    onClick={closeForm}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="departments-primary"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : editingId
                      ? "Save Changes"
                      : "Create Department"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {staffDepartment && (
          <div className="departments-overlay" onClick={() => setStaffDepartment(null)}>
            <section className="departments-modal" onClick={(event) => event.stopPropagation()}>
              <div className="departments-modal-heading"><div><h2>{staffDepartment.name} Staff</h2><p>Staff accounts mapped to this department.</p></div><button onClick={() => setStaffDepartment(null)}>×</button></div>
              {staffLoading ? <p>Loading staff…</p> : departmentStaff.length ? <ul className="department-staff-list">{departmentStaff.map((member) => <li key={member._id}><strong>{member.firstName} {member.lastName}</strong><span>{member.email} · {member.roles.join(", ")} · {member.accountStatus}</span></li>)}</ul> : <p>No staff are assigned to this department.</p>}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
