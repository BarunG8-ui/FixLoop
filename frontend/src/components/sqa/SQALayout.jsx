
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  ClipboardCheck,
  FileSearch,
  ListChecks,
  ChartNoAxesCombined,
  ShieldCheck,
  LogOut,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import "./SQALayout.css";

const navigation = [
  {
    label: "Dashboard",
    path: "/sqa/dashboard",
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: "Quality Audits",
    path: "/sqa/audits",
    icon: ClipboardCheck,
  },
  {
    label: "Audit Findings",
    path: "/sqa/findings",
    icon: FileSearch,
  },
  {
    label: "Corrective Actions",
    path: "/sqa/corrective-actions",
    icon: ListChecks,
  },
  {
    label: "Quality Reports",
    path: "/sqa/reports",
    icon: ChartNoAxesCombined,
  },
];

export default function SQALayout() {
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();

  const name =
    [user?.firstName, user?.lastName]
      .filter(Boolean)
      .join(" ") || "SQA Officer";

  const initials = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const visibleNavigation = navigation.filter((item) => {
    if (item.path === "/sqa/dashboard") {
      return hasPermission("sqa:read");
    }

    if (item.path === "/sqa/audits") {
      return hasPermission("sqa:read");
    }

    if (
      item.path === "/sqa/findings" ||
      item.path === "/sqa/corrective-actions"
    ) {
      return hasPermission("sqa:audit");
    }

    if (item.path === "/sqa/reports") {
      return hasPermission("sqa:reports");
    }

    return false;
  });

  return (
    <div className="sqa-layout">

      <aside className="sqa-sidebar">

        <div className="sqa-brand">
          <div className="sqa-brand-icon">
            <ShieldCheck size={24} />
          </div>

          <div className="sqa-brand-text">
            <strong>FixLoop</strong>
            <span>QUALITY ASSURANCE</span>
          </div>
        </div>

        <div className="sqa-sidebar-divider" />

        <div className="sqa-nav-heading">
          WORKSPACE
        </div>

        <nav className="sqa-navigation">
          {visibleNavigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                className={({ isActive }) =>
                  `sqa-nav-link ${isActive ? "active" : ""}`
                }
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sqa-sidebar-bottom">

          <div className="sqa-profile">
            <div className="sqa-profile-avatar">
              {initials}
            </div>

            <div className="sqa-profile-details">
              <strong>{name}</strong>
              <span>SQA Officer</span>
            </div>
          </div>

          <button
            type="button"
            className="sqa-logout-button"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>

          <div className="sqa-sidebar-footer">
            FixLoop Campus Management Platform
            <span>Quality Assurance Workspace</span>
          </div>

        </div>

      </aside>

      <div className="sqa-content">
        <Outlet />
      </div>

    </div>
  );
}
