
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Building2,
  GraduationCap,
  CalendarDays,
  Megaphone,
  MessageSquare,
  BarChart3,
  ClipboardList,
  Settings,
  LogOut,
  ChevronRight,
  BookOpen,
  LockKeyhole,
} from "lucide-react";

import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { ADMIN_TERMINOLOGY } from "../../terminology";

import "./AdminSidebar.css";

const navigation = [
  {
    title: "OVERVIEW",
    items: [
      {
        label: ADMIN_TERMINOLOGY.dashboard,
        icon: LayoutDashboard,
        path: "/admin",
        permission: "dashboard:read",
      },
    ],
  },
  {
    title: "MANAGEMENT",
    items: [
      {
        label: ADMIN_TERMINOLOGY.users,
        icon: Users,
        path: "/admin/users",
        permission: "users:read",
      },
      {
        label: ADMIN_TERMINOLOGY.roles,
        icon: ShieldCheck,
        path: "/admin/roles",
        permission: "users:manage_roles",
      },
      {
        label: ADMIN_TERMINOLOGY.departments,
        icon: Building2,
        path: "/admin/departments",
        permission: "departments:read",
      },
      {
        label: ADMIN_TERMINOLOGY.directory,
        icon: GraduationCap,
        path: "/admin/staff",
        permission: "staff:read",
      },
      {
        label: ADMIN_TERMINOLOGY.events,
        icon: CalendarDays,
        path: "/admin/events",
        permission: "events:read",
      },
      { label: "Announcements", icon: Megaphone, path: "/admin/announcements", permission: "announcements:create" },
      { label: "Academic Setup", icon: BookOpen, path: "/admin/academics/academic-years", permission: "academics:read" },
      {
        label: ADMIN_TERMINOLOGY.grievances,
        icon: MessageSquare,
        path: "/admin/complaints",
        permission: "complaints:read",
      },
    ],
  },
  {
    title: "SYSTEM",
    items: [
      {
        label: ADMIN_TERMINOLOGY.analytics,
        icon: BarChart3,
        path: "/admin/analytics",
        permission: "analytics:read",
      },
      {
        label: ADMIN_TERMINOLOGY.auditTrail,
        icon: ClipboardList,
        path: "/admin/audit-logs",
        permission: "audit_logs:read",
      },
      {
        label: ADMIN_TERMINOLOGY.configuration,
        icon: Settings,
        path: "/admin/settings",
        permission: "settings:read",
      },
    ],
  },
];

function AdminSidebar({
  activePath = "/admin",
  onLogout,
  principalView = false,
}) {
  const { user, hasPermission } = useAuth();

  const fullName = [
    user?.firstName,
    user?.lastName,
  ]
    .filter(Boolean)
    .join(" ") || "Administrator";

  const initials = fullName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const roleLabel = (user?.roles || [])
    .map((role) =>
      role === "admin" ? "Super Admin" : role
        .split("_")
        .map((word) =>
          word.charAt(0).toUpperCase() + word.slice(1)
        )
        .join(" ")
    )
    .join(", ") || "User";

  return (
    <aside className="admin-sidebar">

      {/* Brand */}
      <div className="admin-sidebar-brand">
        <div className="admin-brand-logo">F</div>

        <div>
          <h2>FixLoop</h2>
          <span>Campus Administration</span>
        </div>
      </div>

      {/* User Profile */}
      <div className="admin-sidebar-profile">
        <div className="admin-avatar">
          {initials}
        </div>

        <div className="admin-profile-info">
          <strong>{fullName}</strong>
          <span>{roleLabel}</span>
        </div>

        <span className="admin-online-dot" />
      </div>

      {/* Permission-Based Navigation */}
      <nav className="admin-navigation">

        {navigation.map((section) => {
          const visibleItems = section.items.filter(
            (item) => hasPermission(item.permission) && !(principalView && item.path === "/admin/users")
          ).map((item) => item.path === "/admin/complaints" && !hasPermission("complaints:assign") && !hasPermission("complaints:resolve") && !hasPermission("complaints:oversight") && !hasPermission("complaints:department_oversight") && !hasPermission("complaints:sensitive_oversight")
            ? { ...item, label: "Grievance Tracking", path: "/complaints" }
            : item);

          if (visibleItems.length === 0) {
            return null;
          }

          return (
            <div
              className="admin-nav-section"
              key={section.title}
            >
              <p className="admin-nav-heading">
                {section.title}
              </p>

              {visibleItems.map((item) => {
                const Icon = item.icon;
                const active = activePath === item.path;

                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`admin-nav-link ${
                      active ? "active" : ""
                    }`}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon size={18} />

                    <span>{item.label}</span>

                    {active && (
                      <ChevronRight size={15} />
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}

      </nav>

      {/* Footer */}
      <div className="admin-sidebar-footer">
        <Link className="admin-change-password-link" to="/change-password"><LockKeyhole size={18} /><span>Change Password</span></Link>
        <button
          type="button"
          className="admin-logout-button"
          onClick={onLogout}
        >
          <LogOut size={18} />
          <span>Sign Out</span>
        </button>

        <p>FixLoop Platform v1.0</p>
      </div>

    </aside>
  );
}

export default AdminSidebar;
