
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  Download,
  ClipboardCheck,
  FileSearch,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Clock,
  BarChart3,
  ShieldCheck,
} from "lucide-react";

import api from "../../services/api";
import "./QualityReports.css";

function formatLabel(value = "") {
  return String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(date) {
  if (!date) return "Not available";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return "Invalid date";
  }

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getPercentage(value, total) {
  if (!total || total <= 0) return 0;

  return Math.round((value / total) * 100);
}

function DistributionPanel({
  title,
  description,
  icon: Icon,
  items = [],
  total,
  type,
}) {
  const safeItems = Array.isArray(items) ? items : [];

  return (
    <article className="qr-panel">
      <div className="qr-panel-heading">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>

        <Icon size={21} />
      </div>

      {safeItems.length === 0 ? (
        <div className="qr-empty">
          No records available yet.
        </div>
      ) : (
        <div className="qr-distribution-list">
          {safeItems.map((item) => {
            const count = Number(item.count) || 0;
            const percentage = getPercentage(count, total);

            return (
              <div
                className="qr-distribution-item"
                key={item._id || "unknown"}
              >
                <div className="qr-distribution-label">
                  <span>
                    <i
                      className={`qr-dot qr-dot-${type}-${item._id}`}
                    />
                    {formatLabel(item._id)}
                  </span>

                  <strong>
                    {count}
                    <small>{percentage}%</small>
                  </strong>
                </div>

                <div className="qr-progress-track">
                  <div
                    className={`qr-progress-fill qr-fill-${type}-${item._id}`}
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}

export default function QualityReports() {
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
          "Unable to load quality reports."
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

  const auditTotal = useMemo(
    () =>
      auditStatuses.reduce(
        (sum, item) => sum + (Number(item.count) || 0),
        0
      ),
    [auditStatuses]
  );

  const findingStatusTotal = useMemo(
    () =>
      findingStatuses.reduce(
        (sum, item) => sum + (Number(item.count) || 0),
        0
      ),
    [findingStatuses]
  );

  const severityTotal = useMemo(
    () =>
      findingSeverities.reduce(
        (sum, item) => sum + (Number(item.count) || 0),
        0
      ),
    [findingSeverities]
  );

  const resolutionRate = getPercentage(
    Number(overview.resolvedFindings) || 0,
    Number(overview.totalFindings) || 0
  );

  const exportCSV = () => {
    if (!report) return;

    const rows = [
      ["FIXLOOP QUALITY REPORT"],
      ["Generated On", new Date().toLocaleString("en-IN")],
      [],
      ["OVERVIEW"],
      ["Metric", "Value"],
      ["Total Audits", overview.totalAudits ?? 0],
      ["Total Findings", overview.totalFindings ?? 0],
      ["Open Findings", overview.openFindings ?? 0],
      ["Resolved Findings", overview.resolvedFindings ?? 0],
      [],
      ["AUDIT STATUS"],
      ["Status", "Count"],
      ...auditStatuses.map((item) => [
        formatLabel(item._id),
        item.count,
      ]),
      [],
      ["FINDING STATUS"],
      ["Status", "Count"],
      ...findingStatuses.map((item) => [
        formatLabel(item._id),
        item.count,
      ]),
      [],
      ["FINDING SEVERITY"],
      ["Severity", "Count"],
      ...findingSeverities.map((item) => [
        formatLabel(item._id),
        item.count,
      ]),
      [],
      ["RECENT AUDITS"],
      ["Audit", "Status", "Findings", "Created"],
      ...recentAudits.map((audit) => [
        audit.title || "",
        formatLabel(audit.status || ""),
        audit.findings?.length || 0,
        formatDate(audit.createdAt),
      ]),
    ];

    const csvContent = rows
      .map((row) =>
        row
          .map((value) => {
            const safeValue = String(value ?? "");
            return `"${safeValue.replaceAll('"', '""')}"`;
          })
          .join(",")
      )
      .join("\n");

    const blob = new Blob(
      ["\uFEFF" + csvContent],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `FixLoop-Quality-Report-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  };

  return (
    <main className="quality-reports-page">
      <header className="qr-header">
        <div>
          <span className="qr-eyebrow">
            QUALITY ASSURANCE MANAGEMENT
          </span>

          <h1>Quality Reports</h1>

          <p>
            Institutional quality performance, audit outcomes
            and finding analysis.
          </p>
        </div>

        <div className="qr-header-actions">
          <button
            className="qr-button qr-refresh"
            onClick={() => fetchReport(true)}
            disabled={loading || refreshing}
          >
            <RefreshCw
              size={17}
              className={refreshing ? "qr-spinning" : ""}
            />
            Refresh
          </button>

          <button
            className="qr-button qr-export"
            onClick={exportCSV}
            disabled={loading || !report}
          >
            <Download size={17} />
            Export CSV
          </button>
        </div>
      </header>

      {error && (
        <div className="qr-error" role="alert">
          <AlertTriangle size={19} />

          <span>{error}</span>

          <button onClick={() => fetchReport(true)}>
            Retry
          </button>
        </div>
      )}

      <section className="qr-intro">
        <div>
          <span>INSTITUTIONAL QUALITY INTELLIGENCE</span>

          <h2>Quality Performance Overview</h2>

          <p>
            Review institutional audit activity, monitor
            unresolved findings and evaluate quality improvement.
          </p>
        </div>

        <div className="qr-intro-icon">
          <BarChart3 size={38} />
        </div>
      </section>

      <section className="qr-stat-grid">
        <article className="qr-stat-card">
          <div className="qr-stat-top">
            <span>Total Audits</span>
            <ClipboardCheck />
          </div>

          <strong>
            {loading ? "—" : overview.totalAudits ?? 0}
          </strong>

          <small>Recorded institutional audits</small>
        </article>

        <article className="qr-stat-card">
          <div className="qr-stat-top">
            <span>Total Findings</span>
            <FileSearch />
          </div>

          <strong>
            {loading ? "—" : overview.totalFindings ?? 0}
          </strong>

          <small>Recorded quality findings</small>
        </article>

        <article className="qr-stat-card">
          <div className="qr-stat-top">
            <span>Open Findings</span>
            <AlertTriangle />
          </div>

          <strong>
            {loading ? "—" : overview.openFindings ?? 0}
          </strong>

          <small>Findings requiring attention</small>
        </article>

        <article className="qr-stat-card">
          <div className="qr-stat-top">
            <span>Resolved Findings</span>
            <CheckCircle2 />
          </div>

          <strong>
            {loading ? "—" : overview.resolvedFindings ?? 0}
          </strong>

          <small>Findings marked resolved</small>
        </article>
      </section>

      <section className="qr-resolution-panel">
        <div className="qr-resolution-heading">
          <div className="qr-resolution-icon">
            <ShieldCheck size={22} />
          </div>

          <div>
            <h2>Finding Resolution Rate</h2>
            <p>
              Resolved findings compared with all recorded findings.
            </p>
          </div>
        </div>

        <div className="qr-resolution-value">
          {loading ? "—" : `${resolutionRate}%`}
        </div>

        <div className="qr-resolution-track">
          <div
            className="qr-resolution-fill"
            style={{
              width: loading ? "0%" : `${resolutionRate}%`,
            }}
          />
        </div>

        <div className="qr-resolution-caption">
          <span>
            Resolved: {overview.resolvedFindings ?? 0}
          </span>

          <span>
            Total: {overview.totalFindings ?? 0}
          </span>
        </div>
      </section>

      <section className="qr-analysis-grid">
        <DistributionPanel
          title="Audit Status"
          description="Distribution of institutional audits"
          icon={ClipboardCheck}
          items={auditStatuses}
          total={auditTotal}
          type="audit"
        />

        <DistributionPanel
          title="Finding Status"
          description="Current progress of quality findings"
          icon={Activity}
          items={findingStatuses}
          total={findingStatusTotal}
          type="status"
        />

        <DistributionPanel
          title="Finding Severity"
          description="Classification of recorded findings"
          icon={AlertTriangle}
          items={findingSeverities}
          total={severityTotal}
          type="severity"
        />
      </section>

      <section className="qr-panel qr-recent-panel">
        <div className="qr-panel-heading">
          <div>
            <h2>Recent Quality Audits</h2>
            <p>
              Latest audit records from the FixLoop database.
            </p>
          </div>

          <Clock size={21} />
        </div>

        <div className="qr-table-wrapper">
          <table className="qr-table">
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
                  <td colSpan="4" className="qr-empty">
                    Loading report data...
                  </td>
                </tr>
              ) : recentAudits.length === 0 ? (
                <tr>
                  <td colSpan="4" className="qr-empty">
                    No quality audits available.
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
                        className={`qr-status-badge qr-status-${audit.status}`}
                      >
                        {formatLabel(audit.status)}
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

      <footer className="qr-footer">
        FixLoop Campus Management Platform · Quality Reports
      </footer>
    </main>
  );
}
