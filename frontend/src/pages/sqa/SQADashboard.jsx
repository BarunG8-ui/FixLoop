
import { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  ClipboardCheck,
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  Clock,
  Activity,
} from "lucide-react";

import api from "../../services/api";
import AnnouncementFeed from "../../components/AnnouncementFeed";
import "./SQADashboard.css";

function formatStatus(status = "") {
  return status
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(date) {
  if (!date) return "Not scheduled";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "Invalid date";

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function SQADashboard() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchReport = useCallback(async (refresh = false) => {
    if (refresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const response = await api.get("/sqa/reports");

      if (!response.data?.success || !response.data?.data) {
        throw new Error("Invalid quality report response.");
      }

      setReport(response.data.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load the SQA dashboard."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const overview = report?.overview || {};

  const auditStatuses = report?.auditStatuses || [];
  const findingStatuses = report?.findingsByStatus || [];
  const findingSeverities = report?.findingsBySeverity || [];
  const recentAudits = report?.recentAudits || [];

  const auditStatusTotal = auditStatuses.reduce(
    (sum, item) => sum + item.count,
    0
  );

  const severityTotal = findingSeverities.reduce(
    (sum, item) => sum + item.count,
    0
  );

  return (
    <main className="sqa-dashboard">
      <header className="sqa-header">
        <div>
          <span className="sqa-eyebrow">
            QUALITY ASSURANCE MANAGEMENT
          </span>

          <h1>SQA Dashboard</h1>

          <p>
            Monitor institutional audits, quality findings and
            corrective actions.
          </p>
        </div>

        <button
          className="sqa-refresh-button"
          onClick={() => fetchReport(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw
            size={17}
            className={refreshing ? "sqa-spinning" : ""}
          />
          Refresh
        </button>
      </header>

      {error && (
        <div className="sqa-error" role="alert">
          <AlertTriangle size={18} />
          <span>{error}</span>

          <button onClick={() => fetchReport(true)}>
            Retry
          </button>
        </div>
      )}

      <section className="sqa-welcome">
        <div>
          <span>QUALITY CONTROL CENTER</span>
          <h2>Institutional Quality Overview</h2>
          <p>
            Review audit progress and identify outstanding
            quality issues across the institution.
          </p>
        </div>

        <div className="sqa-welcome-icon">
          <Activity size={38} />
        </div>
      </section>

      <AnnouncementFeed />

      <section className="sqa-stat-grid">
        <article className="sqa-stat-card">
          <div className="sqa-stat-top">
            <span>Total Audits</span>
            <ClipboardCheck />
          </div>

          <strong>
            {loading ? "—" : overview.totalAudits ?? 0}
          </strong>

          <small>Institutional quality audits</small>
        </article>

        <article className="sqa-stat-card">
          <div className="sqa-stat-top">
            <span>Total Findings</span>
            <FileSearch />
          </div>

          <strong>
            {loading ? "—" : overview.totalFindings ?? 0}
          </strong>

          <small>Recorded audit findings</small>
        </article>

        <article className="sqa-stat-card">
          <div className="sqa-stat-top">
            <span>Open Findings</span>
            <AlertTriangle />
          </div>

          <strong>
            {loading ? "—" : overview.openFindings ?? 0}
          </strong>

          <small>Findings requiring attention</small>
        </article>

        <article className="sqa-stat-card">
          <div className="sqa-stat-top">
            <span>Resolved Findings</span>
            <CheckCircle2 />
          </div>

          <strong>
            {loading ? "—" : overview.resolvedFindings ?? 0}
          </strong>

          <small>Findings marked resolved</small>
        </article>
      </section>

      <section className="sqa-overview-grid">
        <article className="sqa-panel">
          <div className="sqa-panel-heading">
            <div>
              <h2>Audit Status</h2>
              <p>Distribution of institutional audits</p>
            </div>

            <ClipboardCheck size={21} />
          </div>

          {loading ? (
            <p className="sqa-empty">Loading audit statistics...</p>
          ) : auditStatuses.length === 0 ? (
            <p className="sqa-empty">
              No audit records available yet.
            </p>
          ) : (
            <>
              <div className="sqa-status-total">
                <strong>{auditStatusTotal}</strong>
                <span>Total audits</span>
              </div>

              <div className="sqa-status-list">
                {auditStatuses.map((item) => (
                  <div className="sqa-status-row" key={item._id}>
                    <span className="sqa-status-label">
                      <i className={`sqa-dot sqa-dot-${item._id}`} />
                      {formatStatus(item._id)}
                    </span>

                    <strong>{item.count}</strong>
                  </div>
                ))}
              </div>
            </>
          )}
        </article>

        <article className="sqa-panel">
          <div className="sqa-panel-heading">
            <div>
              <h2>Finding Severity</h2>
              <p>Classification of recorded findings</p>
            </div>

            <AlertTriangle size={21} />
          </div>

          {loading ? (
            <p className="sqa-empty">Loading finding statistics...</p>
          ) : findingSeverities.length === 0 ? (
            <p className="sqa-empty">
              No findings recorded yet.
            </p>
          ) : (
            <>
              <div className="sqa-status-total">
                <strong>{severityTotal}</strong>
                <span>Total classified findings</span>
              </div>

              <div className="sqa-status-list">
                {findingSeverities.map((item) => (
                  <div className="sqa-status-row" key={item._id}>
                    <span className="sqa-status-label">
                      <i className={`sqa-dot sqa-dot-${item._id}`} />
                      {formatStatus(item._id)}
                    </span>

                    <strong>{item.count}</strong>
                  </div>
                ))}
              </div>
            </>
          )}
        </article>
      </section>

      <section className="sqa-panel sqa-recent-panel">
        <div className="sqa-panel-heading">
          <div>
            <h2>Recent Quality Audits</h2>
            <p>Latest audit records from the FixLoop database</p>
          </div>

          <Clock size={21} />
        </div>

        <div className="sqa-table-wrapper">
          <table className="sqa-table">
            <thead>
              <tr>
                <th>Audit</th>
                <th>Status</th>
                <th>Findings</th>
                <th>Created</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="4" className="sqa-empty">
                    Loading recent audits...
                  </td>
                </tr>
              ) : recentAudits.length === 0 ? (
                <tr>
                  <td colSpan="4" className="sqa-empty">
                    No quality audits created yet.
                  </td>
                </tr>
              ) : (
                recentAudits.map((audit) => (
                  <tr key={audit._id}>
                    <td>
                      <strong>{audit.title}</strong>
                    </td>

                    <td>
                      <span
                        className={`sqa-status-badge sqa-badge-${audit.status}`}
                      >
                        {formatStatus(audit.status)}
                      </span>
                    </td>

                    <td>{audit.findings?.length || 0}</td>

                    <td>{formatDate(audit.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="sqa-footer">
        FixLoop Campus Management Platform · Quality Assurance
      </footer>
    </main>
  );
}
