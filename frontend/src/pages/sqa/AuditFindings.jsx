
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import "./AuditFindings.css";

const INITIAL_FORM = {
  auditId: "",
  title: "",
  description: "",
  severity: "medium",
  correctiveAction: "",
  assignedTo: "",
  dueDate: "",
  status: "open"
};

const SEVERITIES = ["low", "medium", "high", "critical"];

const FINDING_STATUSES = [
  "open",
  "in_progress",
  "resolved",
  "accepted_risk"
];

const formatLabel = (value = "") =>
  value.replaceAll("_", " ").replace(/\b\w/g, char => char.toUpperCase());

const formatDate = value => {
  if (!value) return "Not set";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Not set"
    : date.toLocaleDateString();
};

const toDateInput = value => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

function AuditFindings() {
  const { hasPermission } = useAuth();

  const canRead = hasPermission("sqa:read");
  const canManage = hasPermission("sqa:audit");

  const [audits, setAudits] = useState([]);
  const [assignees, setAssignees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [auditFilter, setAuditFilter] = useState("all");

  const [showForm, setShowForm] = useState(false);
  const [editingFinding, setEditingFinding] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);

  const loadAudits = useCallback(async () => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    try {
      setError("");

      const response = await api.get("/sqa/audits", {
        params: { page: 1, limit: 100 }
      });

      const auditList = response.data?.data?.audits;

      setAudits(Array.isArray(auditList) ? auditList : []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load audit findings. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    loadAudits();
  }, [loadAudits]);

  useEffect(() => {
    if (!canManage) return;
    api.get("/sqa/assignees")
      .then(response => {
        const people = response.data?.data?.assignees;
        setAssignees(Array.isArray(people) ? people : []);
      })
      .catch(err => setError(
        err.response?.data?.message || "Unable to load eligible assignees."
      ));
  }, [canManage]);

  const findings = useMemo(() => {
    return audits.flatMap(audit =>
      (audit.findings || []).map(finding => ({
        ...finding,
        auditId: audit._id,
        auditTitle: audit.title,
        auditStatus: audit.status,
        departmentName:
          audit.department?.name || "Unassigned department",
        isClosed:
          audit.status === "completed" ||
          audit.status === "cancelled"
      }))
    );
  }, [audits]);

  const stats = useMemo(() => ({
    total: findings.length,
    open: findings.filter(item => item.status === "open").length,
    inProgress: findings.filter(
      item => item.status === "in_progress"
    ).length,
    resolved: findings.filter(
      item => item.status === "resolved"
    ).length
  }), [findings]);

  const filteredFindings = useMemo(() => {
    const query = search.trim().toLowerCase();

    return findings.filter(finding => {
      const matchesSearch =
        !query ||
        [
          finding.title,
          finding.description,
          finding.correctiveAction,
          finding.auditTitle,
          finding.departmentName
        ].some(value => String(value || "").toLowerCase().includes(query));

      const matchesSeverity =
        severityFilter === "all" ||
        finding.severity === severityFilter;

      const matchesStatus =
        statusFilter === "all" ||
        finding.status === statusFilter;

      const matchesAudit =
        auditFilter === "all" ||
        finding.auditId === auditFilter;

      return (
        matchesSearch &&
        matchesSeverity &&
        matchesStatus &&
        matchesAudit
      );
    });
  }, [findings, search, severityFilter, statusFilter, auditFilter]);

  const clearMessages = () => {
    setError("");
    setSuccess("");
  };

  const openCreateForm = () => {
    clearMessages();

    const availableAudits = audits.filter(
      audit =>
        audit.status !== "completed" &&
        audit.status !== "cancelled"
    );

    setEditingFinding(null);
    setForm({
      ...INITIAL_FORM,
      auditId: availableAudits[0]?._id || ""
    });
    setShowForm(true);
  };

  const openEditForm = finding => {
    clearMessages();

    setEditingFinding(finding);

    setForm({
      auditId: finding.auditId,
      title: finding.title || "",
      description: finding.description || "",
      severity: finding.severity || "medium",
      correctiveAction: finding.correctiveAction || "",
      assignedTo: finding.assignedTo?._id || finding.assignedTo || "",
      dueDate: toDateInput(finding.dueDate),
      status: finding.status || "open"
    });

    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;

    setShowForm(false);
    setEditingFinding(null);
    setForm(INITIAL_FORM);
  };

  const handleChange = event => {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  };

  const handleSubmit = async event => {
    event.preventDefault();
    clearMessages();

    if (!form.title.trim()) {
      setError("Finding title is required.");
      return;
    }

    if (!editingFinding && !form.auditId) {
      setError("Please select an active audit.");
      return;
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      severity: form.severity,
      correctiveAction: form.correctiveAction.trim(),
      assignedTo: form.assignedTo || null,
      dueDate: form.dueDate
        ? new Date(`${form.dueDate}T00:00:00`).toISOString()
        : null
    };

    if (editingFinding) {
      payload.status = form.status;
    }

    try {
      setSaving(true);

      if (editingFinding) {
        await api.patch(
          `/sqa/audits/${editingFinding.auditId}/findings/${editingFinding._id}`,
          payload
        );

        setSuccess("Finding updated successfully.");
      } else {
        await api.post(
          `/sqa/audits/${form.auditId}/findings`,
          payload
        );

        setSuccess("Finding created successfully.");
      }

      setShowForm(false);
      setEditingFinding(null);
      setForm(INITIAL_FORM);

      await loadAudits();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to save the finding. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (finding, status) => {
    clearMessages();

    const updateKey = `${finding.auditId}-${finding._id}`;

    try {
      setUpdatingId(updateKey);

      await api.patch(
        `/sqa/audits/${finding.auditId}/findings/${finding._id}`,
        { status }
      );

      setSuccess("Finding status updated successfully.");
      await loadAudits();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to update finding status."
      );
    } finally {
      setUpdatingId("");
    }
  };

  if (!canRead) {
    return (
      <main className="quality-audits-page">
        <section className="af-access-denied">
          <h2>Access restricted</h2>
          <p>You do not have permission to view quality audit findings.</p>
        </section>
      </main>
    );
  }

  const activeAudits = audits.filter(
    audit =>
      audit.status !== "completed" &&
      audit.status !== "cancelled"
  );

  return (
    <main className="quality-audits-page audit-findings-page">
      <header className="qa-page-header">
        <div>
          <span className="qa-eyebrow">SQA WORKSPACE</span>
          <h1>Audit Findings</h1>
          <p>
            Record, monitor and resolve quality issues identified
            during institutional audits.
          </p>
        </div>

        <div className="af-header-actions">
          <button
            type="button"
            className="qa-refresh-button"
            onClick={loadAudits}
            disabled={loading}
          >
            Refresh
          </button>

          {canManage && (
            <button
              type="button"
              className="qa-primary-button"
              onClick={openCreateForm}
              disabled={activeAudits.length === 0}
            >
              + Add Finding
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="qa-message qa-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>×</button>
        </div>
      )}

      {success && (
        <div className="qa-message qa-success" role="status">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess("")}>×</button>
        </div>
      )}

      <section className="qa-stats-grid af-stats-grid">
        <article className="qa-stat-card">
          <span>Total Findings</span>
          <strong>{stats.total}</strong>
          <small>Across all loaded audits</small>
        </article>

        <article className="qa-stat-card">
          <span>Open</span>
          <strong>{stats.open}</strong>
          <small>Awaiting action</small>
        </article>

        <article className="qa-stat-card">
          <span>In Progress</span>
          <strong>{stats.inProgress}</strong>
          <small>Under corrective action</small>
        </article>

        <article className="qa-stat-card">
          <span>Resolved</span>
          <strong>{stats.resolved}</strong>
          <small>Marked as resolved</small>
        </article>
      </section>

      <section className="qa-audit-panel">
        <div className="qa-panel-heading">
          <div>
            <h2>Finding Register</h2>
            <p>
              {filteredFindings.length} of {findings.length} findings
            </p>
          </div>
        </div>

        <div className="qa-toolbar af-toolbar">
          <input
            type="search"
            placeholder="Search findings, audits or departments..."
            value={search}
            onChange={event => setSearch(event.target.value)}
            aria-label="Search findings"
          />

          <select
            value={auditFilter}
            onChange={event => setAuditFilter(event.target.value)}
            aria-label="Filter by audit"
          >
            <option value="all">All Audits</option>
            {audits.map(audit => (
              <option key={audit._id} value={audit._id}>
                {audit.title}
              </option>
            ))}
          </select>

          <select
            value={severityFilter}
            onChange={event => setSeverityFilter(event.target.value)}
            aria-label="Filter by severity"
          >
            <option value="all">All Severities</option>
            {SEVERITIES.map(severity => (
              <option key={severity} value={severity}>
                {formatLabel(severity)}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={event => setStatusFilter(event.target.value)}
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            {FINDING_STATUSES.map(status => (
              <option key={status} value={status}>
                {formatLabel(status)}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="qa-empty">Loading audit findings...</div>
        ) : (
          <div className="qa-table-wrapper">
            <table className="qa-audit-table af-table">
              <thead>
                <tr>
                  <th>Finding</th>
                  <th>Audit / Department</th>
                  <th>Severity</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  {canManage && <th>Actions</th>}
                </tr>
              </thead>

              <tbody>
                {filteredFindings.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canManage ? 6 : 5}
                      className="qa-empty"
                    >
                      No findings match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredFindings.map(finding => {
                    const updateKey =
                      `${finding.auditId}-${finding._id}`;

                    return (
                      <tr key={updateKey}>
                        <td>
                          <strong>{finding.title}</strong>
                          <small>
                            {finding.description || "No description provided"}
                          </small>
                        </td>

                        <td>
                          <strong>{finding.auditTitle}</strong>
                          <small>{finding.departmentName}</small>
                          <small>Assigned to: {finding.assignedTo
                            ? [finding.assignedTo.firstName, finding.assignedTo.lastName].filter(Boolean).join(" ") || finding.assignedTo.email
                            : "Unassigned"}</small>
                        </td>

                        <td>
                          <span
                            className={`af-severity af-severity-${finding.severity}`}
                          >
                            {formatLabel(finding.severity)}
                          </span>
                        </td>

                        <td>{formatDate(finding.dueDate)}</td>

                        <td>
                          {canManage && !finding.isClosed ? (
                            <select
                              className="af-status-select"
                              value={finding.status}
                              disabled={updatingId === updateKey}
                              onChange={event =>
                                handleQuickStatusChange(
                                  finding,
                                  event.target.value
                                )
                              }
                              aria-label={`Change status for ${finding.title}`}
                            >
                              {FINDING_STATUSES.map(status => (
                                <option key={status} value={status}>
                                  {formatLabel(status)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`qa-status af-status-${finding.status}`}
                            >
                              {formatLabel(finding.status)}
                            </span>
                          )}
                        </td>

                        {canManage && (
                          <td>
                            <button
                              type="button"
                              className="af-edit-button"
                              disabled={finding.isClosed}
                              onClick={() => openEditForm(finding)}
                            >
                              Edit
                            </button>
                            {finding.isClosed && (
                              <small className="af-locked-note">
                                Audit closed
                              </small>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showForm && (
        <div
          className="qa-modal-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <section
            className="qa-modal af-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="af-modal-title"
          >
            <div className="qa-modal-header">
              <div>
                <h2 id="af-modal-title">
                  {editingFinding ? "Update Finding" : "Add Audit Finding"}
                </h2>
                <p>
                  Provide accurate details for the quality finding.
                </p>
              </div>

              <button
                type="button"
                className="qa-close-button"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close form"
              >
                ×
              </button>
            </div>

            <form className="qa-audit-form" onSubmit={handleSubmit}>
              {!editingFinding && (
                <label>
                  Select Audit *
                  <select
                    name="auditId"
                    value={form.auditId}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Choose an active audit</option>
                    {activeAudits.map(audit => (
                      <option key={audit._id} value={audit._id}>
                        {audit.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label>
                Finding Title *
                <input
                  name="title"
                  value={form.title}
                  onChange={handleChange}
                  maxLength={160}
                  required
                  placeholder="e.g. Incomplete laboratory maintenance records"
                />
              </label>

              <label>
                Description
                <textarea
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  maxLength={3000}
                  rows={3}
                  placeholder="Describe the issue identified during the audit..."
                />
              </label>

              <label>
                Severity *
                <select
                  name="severity"
                  value={form.severity}
                  onChange={handleChange}
                  required
                >
                  {SEVERITIES.map(severity => (
                    <option key={severity} value={severity}>
                      {formatLabel(severity)}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Corrective Action
                <textarea
                  name="correctiveAction"
                  value={form.correctiveAction}
                  onChange={handleChange}
                  maxLength={3000}
                  rows={3}
                  placeholder="Describe the action required to address this finding..."
                />
              </label>

              {canManage && (
                <label>
                  Assign to Teacher / Staff
                  <select
                    name="assignedTo"
                    value={form.assignedTo}
                    onChange={handleChange}
                  >
                    <option value="">Unassigned</option>
                    {assignees
                      .filter(person => {
                        const audit = audits.find(item => item._id === form.auditId);
                        const departmentId = audit?.department?._id || audit?.department;
                        return !departmentId || String(person.department?._id || person.department || "") === String(departmentId);
                      })
                      .map(person => (
                        <option key={person._id} value={person._id}>
                          {[person.firstName, person.lastName].filter(Boolean).join(" ")} · {person.department?.name || "No department"}
                        </option>
                      ))}
                  </select>
                </label>
              )}

              <label>
                Due Date
                <input
                  type="date"
                  name="dueDate"
                  value={form.dueDate}
                  onChange={handleChange}
                />
              </label>

              {editingFinding && (
                <label>
                  Finding Status
                  <select
                    name="status"
                    value={form.status}
                    onChange={handleChange}
                    required
                  >
                    {FINDING_STATUSES.map(status => (
                      <option key={status} value={status}>
                        {formatLabel(status)}
                      </option>
                    ))}
                  </select>
                </label>
              )}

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
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingFinding
                      ? "Save Changes"
                      : "Create Finding"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default AuditFindings;
