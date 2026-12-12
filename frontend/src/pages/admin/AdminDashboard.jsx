
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
  Users,
  GraduationCap,
  UserCheck,
  AlertCircle,
  CalendarDays,
  CalendarCheck2,
  MessageSquare,
  ArrowUpRight,
  Activity,
  Clock,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";

import AdminSidebar from "../../components/admin/AdminSidebar";
import BackendStatus from "../../components/admin/BackendStatus";

import { getAdminDashboardStats, getAttendanceOverview, getPrincipalDashboardStats } from "../../services/adminDashboardService";
import { useAuth } from "../../context/AuthContext";
import AnnouncementFeed from "../../components/AnnouncementFeed";

import "./AdminDashboard.css";

// Permission-based quick actions
const quickActions = [
  {
    label: "Manage Users",
    path: "/admin/users",
    icon: Users,
    permission: "users:read",
  },
  {
    label: "Manage Events",
    path: "/admin/events",
    icon: CalendarDays,
    permission: "events:read",
  },
  { label: "Attendance", path: "/attendance", icon: CalendarCheck2, permission: "attendance:read" },
  {
    label: "View Complaints",
    path: "/admin/complaints",
    icon: MessageSquare,
    permission: "complaints:read",
  },
  {
    label: "Audit Logs",
    path: "/admin/audit-logs",
    icon: ShieldCheck,
    permission: "audit_logs:read",
  },
];

const initialStats = {
  totalUsers: null,
  totalStudents: null,
  activeStaff: null,
  totalFaculty: null,
  totalAdministrators: null,
  pendingRegistrations: null,
  unverifiedAccounts: null,
  suspendedAccounts: null,
  recentRegistrations: [],
  recentLoginActivity: [],
  recentPasswordResetActivity: [],
};

function AdminDashboard() {
  const { user, hasPermission, logout } = useAuth();
  const roles = (user?.roles || []).map((role) => String(role).toLowerCase());
  const isPrincipalView = roles.includes("principal") && !roles.includes("admin");

  const [stats, setStats] = useState(initialStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeDepartments, setActiveDepartments] = useState(null);
  const [attendanceStats, setAttendanceStats] = useState(null);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState("");

  // Load dashboard statistics
  const loadDashboardStats = useCallback(async () => {
    try {
      setError("");
      setLoading(true);

      const response = isPrincipalView
        ? await getPrincipalDashboardStats()
        : await getAdminDashboardStats();

      if (!response.success || !response.data) {
        throw new Error(
          "Invalid dashboard statistics response."
        );
      }

      setStats({
        totalUsers: response.data.totalUsers ?? null,
        totalStudents: response.data.totalStudents,
        activeStaff: response.data.activeStaff,
        totalFaculty: response.data.totalFaculty,
        totalAdministrators: response.data.totalAdministrators,
        pendingRegistrations: response.data.pendingRegistrations,
        unverifiedAccounts: response.data.unverifiedAccounts,
        suspendedAccounts: response.data.suspendedAccounts,
        recentRegistrations: response.data.recentRegistrations || [],
        recentLoginActivity: response.data.recentLoginActivity || [],
        recentPasswordResetActivity: response.data.recentPasswordResetActivity || [],
      });
      setActiveDepartments(response.data.activeDepartments ?? null);

    } catch (err) {
      console.error("Dashboard statistics error:", err);

      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to load dashboard statistics."
      );

    } finally {
      setLoading(false);
    }
  }, [isPrincipalView]);

  useEffect(() => {
    loadDashboardStats();
  }, [loadDashboardStats]);

  useEffect(() => {
    if (!hasPermission("attendance:analytics")) return;
    let cancelled = false;
    setAttendanceLoading(true);
    getAttendanceOverview()
      .then((response) => { if (!cancelled) setAttendanceStats(response.data || null); })
      .catch((requestError) => { if (!cancelled) setAttendanceError(requestError.response?.data?.message || "Attendance overview is unavailable."); })
      .finally(() => { if (!cancelled) setAttendanceLoading(false); });
    return () => { cancelled = true; };
  }, [hasPermission]);

  // Logout using AuthContext
  const handleLogout = async () => {
    await logout();
    window.location.replace("/login");
  };

  // Dashboard statistics
  const administratorStatistics = [
    {
      title: "Total Users",
      value: stats.totalUsers,
      description: "Registered campus members",
      icon: Users,
      color: "blue",
    },
    {
      title: "Students",
      value: stats.totalStudents,
      description: "Student accounts",
      icon: GraduationCap,
      color: "purple",
    },
    {
      title: "Active Staff",
      value: stats.activeStaff,
      description: "Active staff accounts",
      icon: UserCheck,
      color: "green",
    },
    {
      title: "Pending Registrations",
      value: stats.pendingRegistrations,
      description: "Students awaiting approval",
      icon: AlertCircle,
      color: "orange",
    },
    { title: "Faculty", value: stats.totalFaculty, description: "Teacher accounts", icon: UserCheck, color: "green" },
    { title: "Administrators", value: stats.totalAdministrators, description: "Admin accounts", icon: ShieldCheck, color: "blue" },
    { title: "Unverified", value: stats.unverifiedAccounts, description: "Accounts awaiting email verification", icon: Clock, color: "orange" },
    { title: "Suspended", value: stats.suspendedAccounts, description: "Accounts without access", icon: AlertCircle, color: "purple" },
  ];
  const statistics = isPrincipalView
    ? [
        { title: "Students", value: stats.totalStudents, description: "Student accounts", icon: GraduationCap, color: "purple" },
        { title: "Active Staff", value: stats.activeStaff, description: "Active institutional staff", icon: UserCheck, color: "green" },
        { title: "Active Departments", value: activeDepartments, description: "Institutional departments", icon: Users, color: "blue" },
      ]
    : administratorStatistics;

  // Filter actions according to backend permissions
  const visibleQuickActions = quickActions.filter(
    (action) => hasPermission(action.permission) && !(isPrincipalView && action.path === "/admin/users")
  );

  return (
    <div className="admin-dashboard-layout">

      {/* Sidebar */}
      <AdminSidebar
        activePath="/admin"
        onLogout={handleLogout}
        principalView={isPrincipalView}
      />

      <main className="admin-dashboard-main">

        {/* Dashboard Header */}
        <header className="admin-dashboard-header">
          <div>
            <span className="admin-header-label">
              CAMPUS MANAGEMENT SYSTEM
            </span>

            <h1>Institutional Dashboard</h1>

            <p>
              {isPrincipalView ? "Review institution-wide aggregate statistics." : "Monitor and manage your campus from one place."}
            </p>
          </div>

          <button
            type="button"
            className="dashboard-refresh-button"
            onClick={loadDashboardStats}
            disabled={loading}
          >
            <RefreshCw
              size={16}
              className={loading ? "refresh-spinning" : ""}
            />

            <span>Refresh Data</span>
          </button>
        </header>

        {/* Live Backend Connection */}
        <BackendStatus />

        {/* Welcome Section */}
        <section className="admin-welcome-panel">
          <div>
            <span>{isPrincipalView ? "INSTITUTIONAL OVERSIGHT" : "ADMINISTRATION PORTAL"}</span>

            <h2>Welcome to FixLoop</h2>

            <p>
              Your central platform for campus operations,
              communication and institutional management.
            </p>
          </div>

          <div className="welcome-icon">
            <Activity size={42} />
          </div>
        </section>

        {hasPermission("announcements:read") && <AnnouncementFeed />}

        {/* Statistics */}
        <section className="admin-stats-grid">
          {statistics.map((item) => {
            const Icon = item.icon;

            return (
              <article
                className="admin-stat-card"
                key={item.title}
              >
                <div className={`admin-stat-icon ${item.color}`}>
                  <Icon size={22} />
                </div>

                <div className="admin-stat-content">
                  <p>{item.title}</p>

                  <h2>
                    {loading
                      ? "..."
                      : error
                        ? "—"
                        : item.value ?? "—"}
                  </h2>

                  <span>{item.description}</span>
                </div>

                <ArrowUpRight
                  className="admin-stat-arrow"
                  size={18}
                />
              </article>
            );
          })}
        </section>

        {hasPermission("attendance:analytics") && <section className="admin-panel dashboard-attendance-panel"><div className="admin-panel-heading"><div><h3>Attendance operations</h3><p>Institutional aggregates from attendance records</p></div><Link to="/attendance">Open attendance</Link></div>{attendanceError ? <p role="alert">{attendanceError}</p> : <div className="admin-attendance-summary">{[["Sessions", attendanceStats?.sessions], ["Attendance rate", attendanceStats?.percentage == null ? "—" : `${attendanceStats.percentage}%`], ["Absent marks", attendanceStats?.absent], ["Low-attendance student subjects", attendanceStats?.lowAttendanceCount]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{attendanceLoading ? "…" : value ?? "—"}</strong></div>)}</div>}</section>}

        {!isPrincipalView && <section className="admin-activity-columns">
          <div><h2>Recent registrations</h2>{stats.recentRegistrations.length ? stats.recentRegistrations.map((item) => <p key={item._id}>{item.firstName} {item.lastName} · {item.email} <small>{item.accountStatus}</small></p>) : <p>No recent registrations.</p>}</div>
          <div><h2>Recent login activity</h2>{stats.recentLoginActivity.length ? stats.recentLoginActivity.map((item) => <p key={item._id}>{item.firstName} {item.lastName} · {item.email} <small>{item.lastLoginAt ? new Date(item.lastLoginAt).toLocaleString() : ""}</small></p>) : <p>No login activity recorded.</p>}</div>
          <div><h2>Password activity</h2>{stats.recentPasswordResetActivity.length ? stats.recentPasswordResetActivity.map((item) => <p key={item._id}>{item.actor?.name || "Account"} · {item.description} <small>{new Date(item.createdAt).toLocaleString()}</small></p>) : <p>No password changes or resets recorded.</p>}</div>
        </section>}

        {/* Statistics Error */}
        {error && (
          <div className="dashboard-error" role="alert">
            <AlertCircle size={18} />

            <div>
              <strong>Statistics unavailable</strong>
              <p>{error}</p>
            </div>

            <button
              type="button"
              onClick={loadDashboardStats}
              disabled={loading}
            >
              Retry
            </button>
          </div>
        )}

        {/* Dashboard Main Content */}
        <section className="admin-dashboard-content">

          {/* Permission-Based Quick Actions */}
          <div className="admin-panel quick-actions-panel">
            <div className="admin-panel-heading">
              <div>
                <h3>{isPrincipalView ? "Institutional Services" : "Administrative Actions"}</h3>

                <p>
                  {isPrincipalView ? "Access services available to your role." : "Access important management modules."}
                </p>
              </div>
            </div>

            <div className="admin-quick-actions">

              {visibleQuickActions.map((action) => {
                const Icon = action.icon;

                return (
                  <Link
                    to={action.path}
                    className="admin-action-item"
                    key={action.label}
                  >
                    <div className="action-icon">
                      <Icon size={20} />
                    </div>

                    <span>{action.label}</span>

                    <ArrowUpRight size={16} />
                  </Link>
                );
              })}

              {visibleQuickActions.length === 0 && (
                <p>
                  You do not currently have permission
                  to access these management actions.
                </p>
              )}

            </div>
          </div>

          {/* System Status */}
          <div className="admin-panel system-panel">
            <div className="admin-panel-heading">
              <div>
                <h3>Platform Service Status</h3>
                <p>Current service availability</p>
              </div>

              <Activity size={20} />
            </div>

            <div className="system-status-item">
              <span>Application</span>

              <strong className="system-online">
                Operational
              </strong>
            </div>

            <div className="system-status-item">
              <span>Authentication</span>

              <strong className="system-online">
                Protected API
              </strong>
            </div>

            <div className="system-status-item">
              <span>Database</span>

              <strong className="system-online">
                Connected
              </strong>
            </div>

            <div className="system-status-item">
              <span>Real-time services</span>

              <strong className="system-pending">
                Not verified
              </strong>
            </div>
          </div>

        </section>

        {/* Recent Activity */}
        <section className="admin-panel admin-activity-panel">
          <div className="admin-panel-heading">
            <div>
              <h3>Recent Administrative Activity</h3>

              <p>
                Institutional activity monitoring
              </p>
            </div>

            <Clock size={20} />
          </div>

          <div className="admin-empty-state">
            <Activity size={30} />

            <h4>No activity available yet</h4>

            <p>
              Activity records will appear here once the
              audit logging module is connected.
            </p>
          </div>
        </section>

        {/* Footer */}
        <footer className="admin-dashboard-footer">
          <span>
            FixLoop Campus Management Platform
          </span>

          <span>Version 1.0.0</span>
        </footer>

      </main>
    </div>
  );
}

export default AdminDashboard;
