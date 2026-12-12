
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import "./CorrectiveActions.css";

const STATUS_OPTIONS = [
  "open",
  "in_progress",
  "resolved",
  "accepted_risk"
];

const SEVERITY_ORDER = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3
};

const formatLabel = value =>
  String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, char => char.toUpperCase());

const formatDate = value => {
  if (!value) return "Not scheduled";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Not scheduled"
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

function CorrectiveActions() {
  const { hasPermission } = useAuth();

  const canRead = hasPermission("sqa:read");
  const canManage = hasPermission("sqa:audit");

  const [audits, setAudits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");

  const [selectedFinding, setSelectedFinding] = useState(null);
  const [form, setForm] = useState({
    correctiveAction: "",
    dueDate: "",
    status: "open"
  });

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

      const list = response.data?.data?.audits;
      setAudits(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load corrective actions."
      );
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    loadAudits();
  }, [loadAudits]);

  const allFindings = useMemo(() => {
    return audits.flatMap(audit =>
      (audit.findings || []).map(finding => {
        const auditClosed =
          audit.status === "completed" ||
          audit.status === "cancelled";

        const dueDate = finding.dueDate
          ? new Date(finding.dueDate)
          : null;

        const isOverdue =
          dueDate &&
          !Number.isNaN(dueDate.getTime()) &&
          dueDate < new Date() &&
          finding.status !== "resolved" &&
          finding.status !== "accepted_risk";

        return {
          ...finding,
          auditId: audit._id,
          auditTitle: audit.title,
          auditStatus: audit.status,
          departmentName:
            audit.department?.name || "Unassigned department",
          auditClosed,
          isOverdue: Boolean(isOverdue),
          hasAction: Boolean(
            String(finding.correctiveAction || "").trim()
          )
        };
      })
    );
  }, [audits]);

  const findings = useMemo(() => {
    return allFindings.filter(finding =>
      finding.hasAction ||
      finding.status !== "resolved"
    );
  }, [allFindings]);

  const stats = useMemo(() => ({
    total: findings.length,
    planned: findings.filter(item => item.hasAction).length,
    pending: findings.filter(
      item => !item.hasAction && item.status !== "resolved"
    ).length,
    overdue: findings.filter(item => item.isOverdue).length,
    completed: allFindings.filter(
      item =>
        item.status === "resolved" ||
        item.status === "accepted_risk"
    ).length
  }), [findings, allFindings]);

  const filteredFindings = useMemo(() => {
    const query = search.trim().toLowerCase();

    return findings
      .filter(finding => {
        const matchesSearch =
          !query ||
          [
            finding.title,
            finding.description,
            finding.correctiveAction,
            finding.auditTitle,
            finding.departmentName
          ].some(value =>
            String(value || "").toLowerCase().includes(query)
          );

        const matchesStatus =
          statusFilter === "all" ||
          finding.status === statusFilter;

        const matchesSeverity =
          severityFilter === "all" ||
          finding.severity === severityFilter;

        const matchesAction =
          actionFilter === "all" ||
          (actionFilter === "assigned" && finding.hasAction) ||
          (actionFilter === "missing" && !finding.hasAction);

        return (
          matchesSearch &&
          matchesStatus &&
          matchesSeverity &&
          matchesAction
        );
      })
      .sort((a, b) => {
        if (a.isOverdue !== b.isOverdue) {
          return a.isOverdue ? -1 : 1;
        }

        return (
          (SEVERITY_ORDER[a.severity] ?? 4) -
          (SEVERITY_ORDER[b.severity] ?? 4)
        );
      });
  }, [
    findings,
    search,
    statusFilter,
    severityFilter,
    actionFilter
  ]);

  const openEditor = finding => {
    setError("");
    setSuccess("");
    setSelectedFinding(finding);

    setForm({
      correctiveAction: finding.correctiveAction || "",
      dueDate: toDateInput(finding.dueDate),
      status: finding.status || "open"
    });
  };

  const closeEditor = () => {
    if (saving) return;

    setSelectedFinding(null);
    setForm({
      correctiveAction: "",
      dueDate: "",
      status: "open"
    });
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

    if (!selectedFinding) return;

    setError("");
    setSuccess("");

    if (form.correctiveAction.length > 3000) {
      setError("Corrective action must not exceed 3000 characters.");
      return;
    }

    const dueDate = form.dueDate
      ? new Date(`${form.dueDate}T00:00:00`).toISOString()
      : null;

    try {
      setSaving(true);

      await api.patch(
        `/sqa/audits/${selectedFinding.auditId}/findings/${selectedFinding._id}`,
        {
          correctiveAction: form.correctiveAction.trim(),
          dueDate,
          status: form.status
        }
      );

      setSelectedFinding(null);
      setSuccess("Corrective action updated successfully.");

      await loadAudits();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to save the corrective action."
      );
    } finally {
      setSaving(false);
    }
  };

  if (!canRead) {
    return (
      <main className="quality-audits-page">
        <section className="ca-access-denied">
          <h2>Access restricted</h2>
          <p>
            You do not have permission to view corrective actions.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="quality-audits-page corrective-actions-page">
      <header className="qa-page-header">
        <div>
          <span className="qa-eyebrow">SQA WORKSPACE</span>
          <h1>Corrective Actions</h1>
          <p>
            Track improvement plans, deadlines and resolution of audit findings.
          </p>
        </div>

        <button
          type="button"
          className="qa-refresh-button"
          onClick={loadAudits}
          disabled={loading}
        >
          Refresh
        </button>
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

      <section className="qa-stats-grid ca-stats-grid">
        <article className="qa-stat-card">
          <span>Tracked Findings</span>
          <strong>{stats.total}</strong>
          <small>Active and assigned findings</small>
        </article>

        <article className="qa-stat-card">
          <span>Actions Recorded</span>
          <strong>{stats.planned}</strong>
          <small>Corrective plans documented</small>
        </article>

        <article className="qa-stat-card">
          <span>Action Required</span>
          <strong>{stats.pending}</strong>
          <small>Findings without a recorded action</small>
        </article>

        <article className="qa-stat-card">
          <span>Overdue</span>
          <strong>{stats.overdue}</strong>
          <small>Past due and not yet closed</small>
        </article>
      </section>

      <section className="qa-audit-panel">
        <div className="qa-panel-heading">
          <div>
            <h2>Corrective Action Register</h2>
            <p>
              {filteredFindings.length} of {findings.length} records
            </p>
          </div>
        </div>

        <div className="qa-toolbar ca-toolbar">
          <input
            type="search"
            placeholder="Search finding, action, audit or department..."
            value={search}
            onChange={event => setSearch(event.target.value)}
            aria-label="Search corrective actions"
          />

          <select
            value={actionFilter}
            onChange={event => setActionFilter(event.target.value)}
            aria-label="Filter by action availability"
          >
            <option value="all">All Action Records</option>
            <option value="assigned">Action Recorded</option>
            <option value="missing">Action Required</option>
          </select>

          <select
            value={severityFilter}
            onChange={event => setSeverityFilter(event.target.value)}
            aria-label="Filter by severity"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={statusFilter}
            onChange={event => setStatusFilter(event.target.value)}
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map(status => (
              <option key={status} value={status}>
                {formatLabel(status)}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="qa-empty">Loading corrective actions...</div>
        ) : (
          <div className="qa-table-wrapper">
            <table className="qa-audit-table ca-table">
              <thead>
                <tr>
                  <th>Finding</th>
                  <th>Corrective Action</th>
                  <th>Severity</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  {canManage && <th>Management</th>}
                </tr>
              </thead>

              <tbody>
                {filteredFindings.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canManage ? 6 : 5}
                      className="qa-empty"
                    >
                      No corrective action records match your filters.
                    </td>
                  </tr>
                ) : (
                  filteredFindings.map(finding => (
                    <tr key={`${finding.auditId}-${finding._id}`}>
                      <td>
                        <strong>{finding.title}</strong>
                        <small>
                          {finding.auditTitle}
                        </small>
                        <small>
                          {finding.departmentName}
                        </small>
                      </td>

                      <td className="ca-action-cell">
                        {finding.hasAction ? (
                          <span>{finding.correctiveAction}</span>
                        ) : (
                          <span className="ca-missing-action">
                            Action not recorded
                          </span>
                        )}
                      </td>

                      <td>
                        <span
                          className={`af-severity af-severity-${finding.severity}`}
                        >
                          {formatLabel(finding.severity)}
                        </span>
                      </td>

                      <td>
                        <span className={finding.isOverdue ? "ca-overdue" : ""}>
                          {formatDate(finding.dueDate)}
                        </span>
                        {finding.isOverdue && (
                          <small className="ca-overdue-label">
                            Overdue
                          </small>
                        )}
                      </td>

                      <td>
                        <span
                          className={`qa-status af-status-${finding.status}`}
                        >
                          {formatLabel(finding.status)}
                        </span>
                      </td>

                      {canManage && (
                        <td>
                          <button
                            type="button"
                            className="af-edit-button"
                            disabled={finding.auditClosed}
                            onClick={() => openEditor(finding)}
                          >
                            {finding.hasAction ? "Update" : "Add Action"}
                          </button>

                          {finding.auditClosed && (
                            <small className="af-locked-note">
                              Audit closed
                            </small>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="qa-audit-panel ca-completion-panel">
        <div className="qa-panel-heading">
          <div>
            <h2>Resolution Overview</h2>
            <p>
              Findings marked resolved or accepted as risk.
            </p>
          </div>
          <strong>{stats.completed}</strong>
        </div>
        <div className="ca-completion-track">
          <div
            className="ca-completion-fill"
            style={{
              width: `${
                allFindings.length
                  ? (stats.completed / allFindings.length) * 100
                  : 0
              }%`
            }}
          />
        </div>
        <small>
          {allFindings.length
            ? `${Math.round((stats.completed / allFindings.length) * 100)}% of all findings are closed or accepted as risk.`
            : "No findings have been recorded yet."}
        </small>
      </section>

      {selectedFinding && (
        <div
          className="qa-modal-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeEditor();
          }}
        >
          <section
            className="qa-modal ca-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ca-modal-title"
          >
            <div className="qa-modal-header">
              <div>
                <h2 id="ca-modal-title">Manage Corrective Action</h2>
                <p>{selectedFinding.title}</p>
              </div>

              <button
                type="button"
                className="qa-close-button"
                onClick={closeEditor}
                disabled={saving}
                aria-label="Close form"
              >
                ×
              </button>
            </div>

            <form className="qa-audit-form" onSubmit={handleSubmit}>
              <label>
                Corrective Action
                <textarea
                  name="correctiveAction"
                  value={form.correctiveAction}
                  onChange={handleChange}
                  maxLength={3000}
                  rows={5}
                  placeholder="Describe the specific steps required to resolve this finding..."
                />
                <span className="ca-character-count">
                  {form.correctiveAction.length}/3000 characters
                </span>
              </label>

              <label>
                Target Due Date
                <input
                  type="date"
                  name="dueDate"
                  value={form.dueDate}
                  onChange={handleChange}
                />
              </label>

              <label>
                Finding Progress
                <select
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                  required
                >
                  {STATUS_OPTIONS.map(status => (
                    <option key={status} value={status}>
                      {formatLabel(status)}
                    </option>
                  ))}
                </select>
              </label>

              <div className="ca-form-note">
                Saving updates the corrective action, due date and finding
                status on the original audit record.
              </div>

              <div className="qa-modal-actions">
                <button
                  type="button"
                  className="qa-secondary-button"
                  onClick={closeEditor}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="qa-primary-button"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Corrective Action"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default CorrectiveActions;
