
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import { getDepartments } from "../../services/departmentService";
import "./QualityAudits.css";

const initialForm = {
  title: "",
  scope: "",
  objective: "",
  department: "",
  scheduledAt: "",
};

const statusOptions = [
  "planned",
  "in_progress",
  "completed",
  "cancelled",
];

const formatDate = (value) => {
  if (!value) return "Not scheduled";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Invalid date";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatStatus = (status = "") =>
  status.replaceAll("_", " ");

export default function QualityAudits() {
  const { hasPermission } = useAuth();

  const canReadAudits = hasPermission("sqa:read");
  const canManageAudits = hasPermission("sqa:audit");

  const [audits, setAudits] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(initialForm);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAudits = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/sqa/audits", {
        params: {
          page: 1,
          limit: 100,
        },
      });

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Unable to load quality audits."
        );
      }

      setAudits(response.data.data?.audits || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load quality audits."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDepartments = useCallback(async () => {
    if (!canManageAudits) return;

    try {
      const response = await getDepartments({
        page: 1,
        limit: 100,
        status: "active",
      });

      if (!response.success) {
        throw new Error(
          response.message || "Unable to load departments."
        );
      }

      setDepartments(response.data?.departments || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load departments."
      );
    }
  }, [canManageAudits]);

  useEffect(() => {
    if (canReadAudits) {
      loadAudits();
      loadDepartments();
    } else {
      setLoading(false);
    }
  }, [canReadAudits, loadAudits, loadDepartments]);

  const filteredAudits = useMemo(() => {
    return audits.filter((audit) => {
      const departmentName =
        typeof audit.department === "object"
          ? audit.department?.name || ""
          : "";

      const searchText = [
        audit.title,
        audit.scope,
        audit.objective,
        departmentName,
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchText.includes(
        search.trim().toLowerCase()
      );

      const matchesStatus =
        statusFilter === "all" || audit.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [audits, search, statusFilter]);

  const stats = useMemo(() => {
    return {
      total: audits.length,
      planned: audits.filter((item) => item.status === "planned").length,
      inProgress: audits.filter(
        (item) => item.status === "in_progress"
      ).length,
      completed: audits.filter(
        (item) => item.status === "completed"
      ).length,
    };
  }, [audits]);

  const openCreateForm = () => {
    if (!canManageAudits) return;

    setForm(initialForm);
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setForm(initialForm);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!canManageAudits) {
      setError("You do not have permission to create audits.");
      return;
    }

    if (
      !form.title.trim() ||
      !form.scope.trim() ||
      !form.objective.trim() ||
      !form.department ||
      !form.scheduledAt
    ) {
      setError("Please complete all required audit fields.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        title: form.title.trim(),
        scope: form.scope.trim(),
        objective: form.objective.trim(),
        department: form.department,
        scheduledAt: new Date(form.scheduledAt).toISOString(),
      };

      const response = await api.post("/sqa/audits", payload);

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Unable to create audit."
        );
      }

      closeForm();
      setSuccess("Quality audit created successfully.");

      await loadAudits();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to create quality audit."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (audit, status) => {
    if (!canManageAudits) {
      setError("You do not have permission to update audits.");
      return;
    }

    if (audit.status === status) return;

    try {
      setUpdatingId(audit._id);
      setError("");
      setSuccess("");

      const response = await api.patch(
        `/sqa/audits/${audit._id}`,
        { status }
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Unable to update audit."
        );
      }

      setSuccess("Audit status updated successfully.");
      await loadAudits();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to update audit status."
      );
    } finally {
      setUpdatingId(null);
    }
  };

  if (!canReadAudits) {
    return (
      <main className="quality-audits-page">
        <div className="qa-message qa-error" role="alert">
          You do not have permission to view quality audits.
        </div>
      </main>
    );
  }

  return (
    <main className="quality-audits-page">
      <header className="qa-page-header">
        <div>
          <span className="qa-eyebrow">QUALITY ASSURANCE</span>
          <h1>Quality Audits</h1>
          <p>
            Plan, monitor and manage institutional quality audits.
          </p>
        </div>

        {canManageAudits && (
          <button
            type="button"
            className="qa-primary-button"
            onClick={openCreateForm}
          >
            + Create Audit
          </button>
        )}
      </header>

      {error && (
        <div className="qa-message qa-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>
            ×
          </button>
        </div>
      )}

      {success && (
        <div className="qa-message qa-success" role="status">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess("")}>
            ×
          </button>
        </div>
      )}

      <section className="qa-stats-grid">
        <article className="qa-stat-card">
          <span>Total Audits</span>
          <strong>{stats.total}</strong>
          <small>All recorded audits</small>
        </article>

        <article className="qa-stat-card">
          <span>Planned</span>
          <strong>{stats.planned}</strong>
          <small>Awaiting execution</small>
        </article>

        <article className="qa-stat-card">
          <span>In Progress</span>
          <strong>{stats.inProgress}</strong>
          <small>Currently underway</small>
        </article>

        <article className="qa-stat-card">
          <span>Completed</span>
          <strong>{stats.completed}</strong>
          <small>Finished audits</small>
        </article>
      </section>

      <section className="qa-audit-panel">
        <div className="qa-panel-heading">
          <div>
            <h2>Audit Register</h2>
            <p>Institutional audit records and their current status.</p>
          </div>

          <button
            type="button"
            className="qa-refresh-button"
            onClick={loadAudits}
            disabled={loading}
          >
            {loading ? "Loading..." : "↻ Refresh"}
          </button>
        </div>

        <div className="qa-toolbar">
          <input
            type="search"
            placeholder="Search audit or department..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">All statuses</option>

            {statusOptions.map((status) => (
              <option key={status} value={status}>
                {formatStatus(status)}
              </option>
            ))}
          </select>
        </div>

        <div className="qa-table-wrapper">
          <table className="qa-audit-table">
            <thead>
              <tr>
                <th>Audit</th>
                <th>Department</th>
                <th>Scheduled Date</th>
                <th>Findings</th>
                <th>Status</th>

                {canManageAudits && <th>Update Status</th>}
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={canManageAudits ? 6 : 5}
                    className="qa-empty"
                  >
                    Loading audit records...
                  </td>
                </tr>
              ) : filteredAudits.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManageAudits ? 6 : 5}
                    className="qa-empty"
                  >
                    No quality audits found.
                  </td>
                </tr>
              ) : (
                filteredAudits.map((audit) => (
                  <tr key={audit._id}>
                    <td>
                      <strong>{audit.title}</strong>
                      <small>{audit.scope || "No scope provided"}</small>
                    </td>

                    <td>
                      {typeof audit.department === "object"
                        ? audit.department?.name || "Unassigned"
                        : "Unassigned"}
                    </td>

                    <td>{formatDate(audit.scheduledAt)}</td>

                    <td>{audit.findings?.length || 0}</td>

                    <td>
                      <span
                        className={`qa-status qa-status-${audit.status}`}
                      >
                        {formatStatus(audit.status)}
                      </span>
                    </td>

                    {canManageAudits && (
                      <td>
                        <select
                          value={audit.status}
                          disabled={
                            updatingId === audit._id ||
                            audit.status === "completed" ||
                            audit.status === "cancelled"
                          }
                          onChange={(event) =>
                            handleStatusChange(audit, event.target.value)
                          }
                          aria-label={`Update status for ${audit.title}`}
                        >
                          {statusOptions.map((status) => (
                            <option key={status} value={status}>
                              {formatStatus(status)}
                            </option>
                          ))}
                        </select>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="qa-table-footer">
          Showing {filteredAudits.length} of {audits.length} audits
        </div>
      </section>

      {showForm && canManageAudits && (
        <div className="qa-modal-overlay">
          <section
            className="qa-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="qa-modal-title"
          >
            <div className="qa-modal-header">
              <div>
                <span className="qa-eyebrow">QUALITY ASSURANCE</span>
                <h2 id="qa-modal-title">Create Quality Audit</h2>
                <p>Enter the details for the new institutional audit.</p>
              </div>

              <button
                type="button"
                className="qa-modal-close"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit} className="qa-audit-form">
              <label>
                Audit Title *
                <input
                  type="text"
                  value={form.title}
                  onChange={(event) =>
                    setForm({ ...form, title: event.target.value })
                  }
                  placeholder="e.g. Academic Process Quality Audit"
                  maxLength={150}
                  required
                />
              </label>

              <label>
                Department *
                <select
                  value={form.department}
                  onChange={(event) =>
                    setForm({ ...form, department: event.target.value })
                  }
                  required
                >
                  <option value="">Select department</option>

                  {departments.map((department) => (
                    <option key={department._id} value={department._id}>
                      {department.name}
                    </option>
                  ))}
                </select>

                {departments.length === 0 && (
                  <small className="qa-field-hint">
                    No active departments were loaded. Check department
                    availability and your access permissions.
                  </small>
                )}
              </label>

              <label>
                Audit Scope *
                <textarea
                  value={form.scope}
                  onChange={(event) =>
                    setForm({ ...form, scope: event.target.value })
                  }
                  placeholder="Describe the processes, activities or areas covered..."
                  rows={3}
                  maxLength={2000}
                  required
                />
              </label>

              <label>
                Audit Objective *
                <textarea
                  value={form.objective}
                  onChange={(event) =>
                    setForm({ ...form, objective: event.target.value })
                  }
                  placeholder="Explain what this audit intends to evaluate..."
                  rows={3}
                  maxLength={2000}
                  required
                />
              </label>

              <label>
                Scheduled Date *
                <input
                  type="datetime-local"
                  value={form.scheduledAt}
                  onChange={(event) =>
                    setForm({ ...form, scheduledAt: event.target.value })
                  }
                  required
                />
              </label>

              <div className="qa-modal-actions">
                <button
                  type="button"
                  className="qa-secondary-button"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="qa-primary-button"
                  disabled={saving || departments.length === 0}
                >
                  {saving ? "Creating..." : "Create Audit"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
