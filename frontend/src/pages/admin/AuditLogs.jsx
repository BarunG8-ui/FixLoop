
import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  ClipboardList,
  CalendarDays,
  User,
  Filter,
  AlertCircle,
} from "lucide-react";

import AdminSidebar from "../../components/admin/AdminSidebar";
import { useAuth } from "../../context/AuthContext";
import { getAuditLogs } from "../../services/auditLogService";

import "./AuditLogs.css";
import { ADMIN_TERMINOLOGY } from "../../terminology";

const formatDate = (date) => {
  if (!date) return "—";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "—";

  return parsedDate.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getActionClass = (action = "") => {
  const value = action.toLowerCase();

  if (value.includes("create")) return "audit-action-create";
  if (value.includes("update")) return "audit-action-update";
  if (value.includes("delete")) return "audit-action-delete";
  if (value.includes("login")) return "audit-action-login";

  return "audit-action-default";
};

const getInitials = (name = "User") =>
  name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function AuditLogs() {
  const { user } = useAuth();

  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [resource, setResource] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [selectedLog, setSelectedLog] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLogs = useCallback(
    async (page = 1) => {
      try {
        setLoading(true);
        setError("");

        const response = await getAuditLogs({
          page,
          limit: 20,
          search,
          action,
          resource,
          from,
          to,
        });

        if (!response?.success) {
          throw new Error(
            response?.message || "Unable to retrieve audit logs."
          );
        }

        const result = response.data || {};

        setLogs(Array.isArray(result.logs) ? result.logs : []);

        setPagination(
          result.pagination || {
            page,
            limit: 20,
            total: 0,
            totalPages: 1,
          }
        );
      } catch (err) {
        console.error("Audit logs error:", err);

        setError(
          err.response?.data?.message ||
            err.message ||
            "Failed to load audit logs."
        );

        setLogs([]);
      } finally {
        setLoading(false);
      }
    },
    [search, action, resource, from, to]
  );

  useEffect(() => {
    const timeout = setTimeout(() => {
      loadLogs(1);
    }, 300);

    return () => clearTimeout(timeout);
  }, [loadLogs]);

  const handleReset = () => {
    setSearch("");
    setAction("");
    setResource("");
    setFrom("");
    setTo("");
  };

  const totalLogs = pagination.total || 0;

  const currentPage = pagination.page || 1;
  const totalPages = Math.max(pagination.totalPages || 1, 1);

  const startRecord =
    totalLogs === 0 ? 0 : (currentPage - 1) * 20 + 1;

  const endRecord = Math.min(currentPage * 20, totalLogs);

  return (
    <div className="audit-page">

      <AdminSidebar
        activePath="/admin/audit-logs"
      />

      <main className="audit-main">

        {/* Header */}
        <header className="audit-header">
          <div>
            <div className="audit-breadcrumb">
              Administration <span>/</span> Governance <span>/</span> {ADMIN_TERMINOLOGY.auditTrail}
            </div>

            <h1>{ADMIN_TERMINOLOGY.auditTrail}</h1>

            <p>
              Monitor and review administrative activities across FixLoop.
            </p>
          </div>

          <button
            className="audit-refresh-button"
            onClick={() => loadLogs(currentPage)}
            disabled={loading}
            type="button"
          >
            <RefreshCw
              size={17}
              className={loading ? "audit-spinning" : ""}
            />
            Refresh
          </button>
        </header>

        {/* Statistics */}
        <section className="audit-stats">

          <div className="audit-stat-card">
            <div className="audit-stat-icon purple">
              <Activity size={22} />
            </div>

            <div>
              <span>Total Activities</span>
              <h2>{totalLogs.toLocaleString("en-IN")}</h2>
              <small>Recorded system activities</small>
            </div>
          </div>

          <div className="audit-stat-card">
            <div className="audit-stat-icon blue">
              <ClipboardList size={22} />
            </div>

            <div>
              <span>Current Page</span>
              <h2>{currentPage}</h2>
              <small>Page {currentPage} of {totalPages}</small>
            </div>
          </div>

          <div className="audit-stat-card">
            <div className="audit-stat-icon green">
              <User size={22} />
            </div>

            <div>
              <span>Activities Displayed</span>
              <h2>{logs.length}</h2>
              <small>Records on this page</small>
            </div>
          </div>

        </section>

        {/* Filters */}
        <section className="audit-filter-card">

          <div className="audit-section-heading">
            <div>
              <Filter size={19} />
              <h3>Filter Activities</h3>
            </div>

            <button
              className="audit-reset-button"
              type="button"
              onClick={handleReset}
            >
              Reset filters
            </button>
          </div>

          <div className="audit-filters">

            <div className="audit-search-wrapper">
              <Search size={18} />

              <input
                type="text"
                placeholder="Search user, action or resource..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              value={action}
              onChange={(e) => setAction(e.target.value)}
              aria-label="Filter by action"
            >
              <option value="">All Actions</option>
              <option value="CREATE">Create</option>
              <option value="UPDATE">Update</option>
              <option value="DELETE">Delete</option>
              <option value="LOGIN">Login</option>
            </select>

            <input
              type="text"
              placeholder="Resource (e.g. users)"
              value={resource}
              onChange={(e) => setResource(e.target.value)}
              aria-label="Filter by resource"
            />

            <div className="audit-date-input">
              <CalendarDays size={16} />
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                aria-label="From date"
              />
            </div>

            <div className="audit-date-input">
              <CalendarDays size={16} />
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
                aria-label="To date"
              />
            </div>

          </div>
        </section>

        {/* Activity Table */}
        <section className="audit-table-card">

          <div className="audit-table-heading">
            <div>
              <h3>Activity History</h3>
              <p>Review recorded user and system activities.</p>
            </div>

            <span className="audit-record-count">
              {totalLogs} Records
            </span>
          </div>

          {error && (
            <div className="audit-error">
              <AlertCircle size={19} />
              <span>{error}</span>

              <button
                type="button"
                onClick={() => loadLogs(currentPage)}
              >
                Retry
              </button>
            </div>
          )}

          <div className="audit-table-container">
            <table className="audit-table">

              <thead>
                <tr>
                  <th>USER</th>
                  <th>ACTION</th>
                  <th>RESOURCE</th>
                  <th>METHOD</th>
                  <th>DATE & TIME</th>
                  <th>DETAILS</th>
                </tr>
              </thead>

              <tbody>

                {loading ? (
                  <tr>
                    <td colSpan="6" className="audit-empty">
                      <RefreshCw className="audit-spinning" size={22} />
                      <span>Loading audit records...</span>
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="audit-empty">
                      <ClipboardList size={34} />
                      <strong>No audit records found</strong>
                      <span>
                        Activities will appear here when recorded by the system.
                      </span>
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log._id || log.id}>
                      <td>
                        <div className="audit-user-cell">
                          <div className="audit-user-avatar">
                            {getInitials(log.actor?.name)}
                          </div>

                          <div>
                            <strong>
                              {log.actor?.name || "Unknown User"}
                            </strong>

                            <span>
                              {log.actor?.email || "—"}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span
                          className={`audit-action-badge ${getActionClass(
                            log.action
                          )}`}
                        >
                          {log.action || "ACTIVITY"}
                        </span>
                      </td>

                      <td>
                        <span className="audit-resource">
                          {log.resource || "—"}
                        </span>
                      </td>

                      <td>
                        <span className="audit-method">
                          {log.request?.method || "—"}
                        </span>
                      </td>

                      <td className="audit-date">
                        {formatDate(log.createdAt)}
                      </td>

                      <td>
                        <button
                          type="button"
                          className="audit-view-button"
                          onClick={() => setSelectedLog(log)}
                          aria-label="View audit log details"
                        >
                          <Eye size={16} />
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                )}

              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="audit-pagination">

            <span>
              Showing {startRecord}–{endRecord} of {totalLogs} records
            </span>

            <div className="audit-pagination-controls">

              <button
                type="button"
                disabled={loading || currentPage <= 1}
                onClick={() => loadLogs(currentPage - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft size={18} />
              </button>

              <span>
                Page {currentPage} of {totalPages}
              </span>

              <button
                type="button"
                disabled={loading || currentPage >= totalPages}
                onClick={() => loadLogs(currentPage + 1)}
                aria-label="Next page"
              >
                <ChevronRight size={18} />
              </button>

            </div>
          </div>

        </section>

        <footer className="audit-footer">
          FixLoop Administration System · Audit & Activity Monitoring
        </footer>

      </main>

      {/* Details Modal */}
      {selectedLog && (
        <div
          className="audit-modal-overlay"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="audit-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-modal-title"
          >
            <div className="audit-modal-header">
              <div>
                <span>ACTIVITY DETAILS</span>
                <h2 id="audit-modal-title">Audit Trail Record</h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                aria-label="Close details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="audit-modal-body">

              <div className="audit-detail-row">
                <span>Action</span>
                <strong>{selectedLog.action || "—"}</strong>
              </div>

              <div className="audit-detail-row">
                <span>User</span>
                <strong>{selectedLog.actor?.name || "Unknown User"}</strong>
              </div>

              <div className="audit-detail-row">
                <span>Email</span>
                <strong>{selectedLog.actor?.email || "—"}</strong>
              </div>

              <div className="audit-detail-row">
                <span>Roles</span>
                <strong>
                  {selectedLog.actor?.roles?.join(", ") || "—"}
                </strong>
              </div>

              <div className="audit-detail-row">
                <span>Resource</span>
                <strong>{selectedLog.resource || "—"}</strong>
              </div>

              <div className="audit-detail-row">
                <span>Resource ID</span>
                <strong>{selectedLog.resourceId || "—"}</strong>
              </div>

              <div className="audit-detail-row">
                <span>HTTP Method</span>
                <strong>{selectedLog.request?.method || "—"}</strong>
              </div>

              <div className="audit-detail-row">
                <span>Request Path</span>
                <strong>{selectedLog.request?.path || "—"}</strong>
              </div>

              <div className="audit-detail-row">
                <span>Status Code</span>
                <strong>{selectedLog.statusCode || "—"}</strong>
              </div>

              <div className="audit-detail-row">
                <span>IP Address</span>
                <strong>{selectedLog.request?.ip || "—"}</strong>
              </div>

              <div className="audit-detail-row">
                <span>Date & Time</span>
                <strong>{formatDate(selectedLog.createdAt)}</strong>
              </div>

              <div className="audit-description">
                <span>Description</span>
                <p>
                  {selectedLog.description || "No description available."}
                </p>
              </div>

              <div className="audit-description">
                <span>User Agent</span>
                <p>
                  {selectedLog.request?.userAgent || "—"}
                </p>
              </div>

            </div>

            <div className="audit-modal-footer">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

export default AuditLogs;
