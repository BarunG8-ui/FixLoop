
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Users,
  UserCheck,
  GraduationCap,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  TrendingUp,
  RefreshCw,
  BarChart3,
  ShieldCheck,
  Clock3,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Download,
} from "lucide-react";

import AdminSidebar from "../../components/admin/AdminSidebar";
import { useAuth } from "../../context/AuthContext";
import { getAnalytics } from "../../services/analyticsService";
import "./Analytics.css";
import { ADMIN_TERMINOLOGY } from "../../terminology";

const today = new Date();
const thirtyDaysAgo = new Date();
thirtyDaysAgo.setDate(today.getDate() - 29);

const toDateInput = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const initialStartDate = toDateInput(thirtyDaysAgo);
const initialEndDate = toDateInput(today);

const formatNumber = (value) =>
  new Intl.NumberFormat().format(Number(value) || 0);

const formatLabel = (value) =>
  String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

function StatCard({ title, value, subtitle, icon: Icon }) {
  return (
    <article className="analytics-stat-card">
      <div className="analytics-stat-content">
        <p>{title}</p>
        <h2>{formatNumber(value)}</h2>
        <span>{subtitle}</span>
      </div>
      <div className="analytics-stat-icon">
        <Icon size={23} />
      </div>
    </article>
  );
}

function BarList({ title, items, labelKey, emptyText }) {
  const maximum = Math.max(
    1,
    ...items.map((item) => Number(item.count) || 0)
  );

  return (
    <section className="analytics-panel">
      <div className="analytics-panel-heading">
        <h3>{title}</h3>
        <BarChart3 size={19} />
      </div>

      {items.length === 0 ? (
        <p className="analytics-empty">{emptyText}</p>
      ) : (
        <div className="analytics-bar-list">
          {items.map((item, index) => {
            const count = Number(item.count) || 0;
            const percentage = (count / maximum) * 100;

            return (
              <div
                className="analytics-bar-item"
                key={`${item[labelKey]}-${index}`}
              >
                <div className="analytics-bar-label">
                  <span>{formatLabel(item[labelKey])}</span>
                  <strong>{formatNumber(count)}</strong>
                </div>
                <div className="analytics-bar-track">
                  <div
                    className="analytics-bar-fill"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function TrendChart({ title, data, colorClass = "" }) {
  const chart = useMemo(() => {
    const values = data.map((item) => Number(item.count) || 0);
    const maximum = Math.max(1, ...values);
    const width = 700;
    const height = 190;
    const horizontalPadding = 18;
    const verticalPadding = 18;
    const usableWidth = width - horizontalPadding * 2;
    const usableHeight = height - verticalPadding * 2;

    const points = values.map((value, index) => {
      const x =
        values.length <= 1
          ? width / 2
          : horizontalPadding +
            (index / (values.length - 1)) * usableWidth;

      const y =
        height -
        verticalPadding -
        (value / maximum) * usableHeight;

      return `${x},${y}`;
    });

    return {
      points: points.join(" "),
      maximum,
      width,
      height,
    };
  }, [data]);

  const firstDate = data[0]?.date || "";
  const lastDate = data[data.length - 1]?.date || "";
  const total = data.reduce(
    (sum, item) => sum + (Number(item.count) || 0),
    0
  );

  return (
    <section className="analytics-panel analytics-trend-panel">
      <div className="analytics-panel-heading">
        <div>
          <h3>{title}</h3>
          <p>{formatNumber(total)} records in selected period</p>
        </div>
        <TrendingUp size={20} />
      </div>

      {data.length === 0 ? (
        <p className="analytics-empty">No trend data available.</p>
      ) : (
        <>
          <div className={`analytics-line-chart ${colorClass}`}>
            <div className="analytics-chart-scale">
              <span>{formatNumber(chart.maximum)}</span>
              <span>{formatNumber(Math.round(chart.maximum / 2))}</span>
              <span>0</span>
            </div>

            <svg
              viewBox={`0 0 ${chart.width} ${chart.height}`}
              role="img"
              aria-label={`${title} trend chart`}
              preserveAspectRatio="none"
            >
              <line x1="0" y1="18" x2="700" y2="18" />
              <line x1="0" y1="95" x2="700" y2="95" />
              <line x1="0" y1="172" x2="700" y2="172" />
              <polyline points={chart.points} />
            </svg>
          </div>

          <div className="analytics-chart-dates">
            <span>{firstDate}</span>
            <span>{lastDate}</span>
          </div>
        </>
      )}
    </section>
  );
}

function Analytics() {
  const { logout } = useAuth();

  const [analytics, setAnalytics] = useState(null);
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(
    async (filters = {}) => {
      try {
        setError("");

        const response = await getAnalytics(filters);

        if (!response?.success || !response.data) {
          throw new Error(
            response?.message || "Unable to retrieve analytics."
          );
        }

        setAnalytics(response.data);
      } catch (err) {
        setError(
          err.response?.data?.message ||
            err.message ||
            "Unable to load analytics."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    loadAnalytics({
      startDate: initialStartDate,
      endDate: initialEndDate,
    });
  }, [loadAnalytics]);

  const handleApplyFilters = (event) => {
    event.preventDefault();

    if (!startDate || !endDate) {
      setError("Please select both dates.");
      return;
    }

    if (startDate > endDate) {
      setError("Start date cannot be after end date.");
      return;
    }

    const range =
      (new Date(`${endDate}T00:00:00`) -
        new Date(`${startDate}T00:00:00`)) /
        (24 * 60 * 60 * 1000) +
      1;

    if (range > 366) {
      setError("Please select a date range of 366 days or less.");
      return;
    }

    setRefreshing(true);
    loadAnalytics({ startDate, endDate });
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadAnalytics({ startDate, endDate });
  };

  const handleLogout = async () => {
    await logout();
  };

  const exportReport = () => {
    if (!analytics) return;

    const rows = [
      ["FixLoop Analytics Report"],
      ["Start Date", startDate],
      ["End Date", endDate],
      [],
      ["Overview", "Count"],
      ...Object.entries(analytics.overview || {}),
      [],
      ["Period Statistics", "Count"],
      ...Object.entries(analytics.period || {}),
      [],
      ["User Roles", "Count"],
      ...(analytics.userRoleDistribution || []).map((item) => [
        item.role,
        item.count,
      ]),
      [],
      ["Event Status", "Count"],
      ...(analytics.eventStatusDistribution || []).map((item) => [
        item.status,
        item.count,
      ]),
      [],
      ["Event Categories", "Count"],
      ...(analytics.eventCategoryDistribution || []).map((item) => [
        item.category,
        item.count,
      ]),
    ];

    const csv = rows
      .map((row) =>
        row
          .map((value) => {
            const text = String(value ?? "");
            return `"${text.replace(/"/g, '""')}"`;
          })
          .join(",")
      )
      .join("\n");

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `fixloop-analytics-${startDate}-to-${endDate}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const overview = analytics?.overview || {};
  const period = analytics?.period || {};

  return (
    <div className="admin-layout">
      <AdminSidebar
        activePath="/admin/analytics"
        onLogout={handleLogout}
      />

      <main className="admin-main">
        <div className="analytics-page">
          <header className="analytics-header">
            <div>
              <div className="analytics-title">
                <Activity size={27} />
                <h1>{ADMIN_TERMINOLOGY.analytics}</h1>
              </div>
              <p>
                Monitor platform performance, users, departments and events.
              </p>
            </div>

            <div className="analytics-header-actions">
              <button
                type="button"
                className="analytics-secondary-button"
                onClick={handleRefresh}
                disabled={refreshing || loading}
              >
                <RefreshCw size={17} />
                Refresh
              </button>

              <button
                type="button"
                className="analytics-primary-button"
                onClick={exportReport}
                disabled={!analytics}
              >
                <Download size={17} />
                Export CSV
              </button>
            </div>
          </header>

          <form
            className="analytics-filter"
            onSubmit={handleApplyFilters}
          >
            <div>
              <label htmlFor="analytics-start-date">Start Date</label>
              <input
                id="analytics-start-date"
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </div>

            <div>
              <label htmlFor="analytics-end-date">End Date</label>
              <input
                id="analytics-end-date"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </div>

            <button
              type="submit"
              className="analytics-primary-button"
              disabled={refreshing}
            >
              Apply Filters
            </button>
          </form>

          {error && (
            <div className="analytics-error">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {(loading || refreshing) && (
            <div className="analytics-loading">
              <RefreshCw size={21} />
              <span>
                {loading ? "Loading analytics..." : "Updating report..."}
              </span>
            </div>
          )}

          {analytics && (
            <>
              <div className="analytics-section-heading">
                <h2>Platform Overview</h2>
                <span>Current database totals</span>
              </div>

              <div className="analytics-stat-grid">
                <StatCard
                  title="Total Users"
                  value={overview.totalUsers}
                  subtitle="All registered accounts"
                  icon={Users}
                />
                <StatCard
                  title="Active Users"
                  value={overview.activeUsers}
                  subtitle="Active accounts"
                  icon={UserCheck}
                />
                <StatCard
                  title="Students"
                  value={overview.totalStudents}
                  subtitle="Student accounts"
                  icon={GraduationCap}
                />
                <StatCard
                  title="Staff"
                  value={overview.totalStaff}
                  subtitle="Staff and faculty accounts"
                  icon={BriefcaseBusiness}
                />
                <StatCard
                  title="Departments"
                  value={overview.totalDepartments}
                  subtitle={`${formatNumber(
                    overview.activeDepartments
                  )} active departments`}
                  icon={Building2}
                />
                <StatCard
                  title="Total Events"
                  value={overview.totalEvents}
                  subtitle="All recorded events"
                  icon={CalendarDays}
                />
              </div>

              <div className="analytics-section-heading">
                <h2>Selected Period</h2>
                <span>
                  {startDate} to {endDate}
                </span>
              </div>

              <div className="analytics-stat-grid analytics-period-grid">
                <StatCard
                  title="New Users"
                  value={period.newUsers}
                  subtitle="Accounts created in this period"
                  icon={Users}
                />
                <StatCard
                  title="New Events"
                  value={period.newEvents}
                  subtitle="Events created in this period"
                  icon={CalendarDays}
                />
                <StatCard
                  title="Audit Activities"
                  value={period.totalAuditActivities}
                  subtitle="Recorded activities in this period"
                  icon={ShieldCheck}
                />
              </div>

              <div className="analytics-section-heading">
                <h2>Growth Trends</h2>
                <span>Daily records for selected period</span>
              </div>

              <div className="analytics-chart-grid">
                <TrendChart
                  title="User Growth"
                  data={analytics.userGrowth || []}
                />
                <TrendChart
                  title="Event Growth"
                  data={analytics.eventGrowth || []}
                  colorClass="analytics-event-line"
                />
              </div>

              <div className="analytics-section-heading">
                <h2>Distribution Reports</h2>
                <span>Current database distribution</span>
              </div>

              <div className="analytics-chart-grid">
                <BarList
                  title="Users by Role"
                  items={analytics.userRoleDistribution || []}
                  labelKey="role"
                  emptyText="No user role data available."
                />

                <BarList
                  title="Events by Status"
                  items={analytics.eventStatusDistribution || []}
                  labelKey="status"
                  emptyText="No event status data available."
                />

                <BarList
                  title="Events by Category"
                  items={analytics.eventCategoryDistribution || []}
                  labelKey="category"
                  emptyText="No event category data available."
                />

                <BarList
                  title="Audit Actions"
                  items={analytics.auditActionDistribution || []}
                  labelKey="action"
                  emptyText="No audit activity available."
                />
              </div>

              <section className="analytics-panel analytics-activity-panel">
                <div className="analytics-panel-heading">
                  <div>
                    <h3>Recent Activity</h3>
                    <p>Latest recorded actions in the selected period</p>
                  </div>
                  <Clock3 size={20} />
                </div>

                {(analytics.recentActivities || []).length === 0 ? (
                  <p className="analytics-empty">
                    No recent activities found for this period.
                  </p>
                ) : (
                  <div className="analytics-table-wrapper">
                    <table className="analytics-table">
                      <thead>
                        <tr>
                          <th>User</th>
                          <th>Action</th>
                          <th>Resource</th>
                          <th>Status</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analytics.recentActivities.map((activity) => (
                          <tr key={activity._id}>
                            <td>
                              <div className="analytics-actor">
                                <strong>
                                  {activity.actor?.name || "Unknown User"}
                                </strong>
                                <small>
                                  {activity.actor?.email || "No email"}
                                </small>
                              </div>
                            </td>
                            <td>{formatLabel(activity.action)}</td>
                            <td>{formatLabel(activity.resource)}</td>
                            <td>
                              <span
                                className={`analytics-status ${
                                  activity.statusCode >= 400
                                    ? "analytics-status-failed"
                                    : "analytics-status-success"
                                }`}
                              >
                                {activity.statusCode >= 400 ? (
                                  <XCircle size={14} />
                                ) : (
                                  <CheckCircle2 size={14} />
                                )}
                                {activity.statusCode}
                              </span>
                            </td>
                            <td>
                              {activity.createdAt
                                ? new Date(
                                    activity.createdAt
                                  ).toLocaleString()
                                : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {!loading && !analytics && !error && (
            <div className="analytics-empty-state">
              <BarChart3 size={42} />
              <h2>No analytics data available</h2>
              <p>Refresh the page to try loading the report again.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default Analytics;
