
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  Activity,
  ArrowUpRight,
  BookOpenCheck,
  Building2,
  CalendarDays,
  ClipboardList,
  GraduationCap,
  MessageSquareText,
  LockKeyhole,
  Settings2,
  ShieldCheck,
  UsersRound,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import AnnouncementFeed from "../components/AnnouncementFeed";
import { getPrincipalDashboardStats } from "../services/adminDashboardService";
import { getMyAcademicRecords, getMyTeachingSubjects } from "../services/academicService";
import { getAttendanceOverview, getMyAttendance } from "../services/attendanceService";
import {
  ADMIN_TERMINOLOGY,
  STUDENT_TERMINOLOGY,
} from "../terminology";

import "./Dashboard.css";

// ==========================================
// ROLE CONFIGURATION
// ==========================================

const ROLE_LABELS = {
  student: "Student",
  admin: "Administrator",
  teacher: "Teacher",
  staff: "Staff",
  principal: "Principal",
  sqa_officer: "SQA Officer",
  department_head: "Department Head",
  event_coordinator: "Event Coordinator",
  anti_ragging_council: "Anti-Ragging Council",
};

const ROLE_WELCOME = {
  student: {
    title: "Student Dashboard",
    description: "Access your academic and campus services.",
  },
  teacher: {
    title: "Faculty Dashboard",
    description: "Access your faculty and university services.",
  },
  staff: {
    title: "Staff Dashboard",
    description: "Access your assigned institutional services.",
  },
  principal: {
    title: "Institutional Overview",
    description: "Access your institutional management services.",
  },
  department_head: {
    title: "Department Dashboard",
    description: "Access your department management services.",
  },
  event_coordinator: {
    title: "Events Dashboard",
    description: "Manage and coordinate campus activities.",
  },
  anti_ragging_council: {
    title: "Anti-Ragging Dashboard",
    description: "Access your assigned council services.",
  },
};

// ==========================================
// AVAILABLE SERVICES
// ==========================================

const services = [
  {
    title: STUDENT_TERMINOLOGY.grievanceRedressal,
    description:
      "Submit a grievance and follow its progress using a reference ID.",
    path: "/complaints",
    permission: "complaints:read",
    icon: MessageSquareText,
    tone: "coral",
    group: "Academic and Campus Services",
  },
  {
    title: "Timetable",
    description: "View the class schedule authorized for your account.",
    path: "/timetable",
    permission: "timetable:read",
    icon: CalendarDays,
    tone: "blue",
    group: "Academic and Campus Services",
  },
  {
    title: ADMIN_TERMINOLOGY.events,
    description: "Create and coordinate campus events.",
    path: "/admin/events",
    permission: "events:read",
    icon: CalendarDays,
    tone: "violet",
    group: "Academic and Campus Services",
  },
  {
    title: ADMIN_TERMINOLOGY.departments,
    description: "View and administer university academic departments.",
    path: "/admin/departments",
    permission: "departments:read",
    icon: Building2,
    tone: "blue",
    group: "University Administration",
  },
  {
    title: ADMIN_TERMINOLOGY.directory,
    description: "Administer faculty and staff records.",
    path: "/admin/staff",
    permission: "staff:read",
    icon: GraduationCap,
    tone: "green",
    group: "University Administration",
  },
  {
    title: ADMIN_TERMINOLOGY.users,
    description: "Administer user accounts and institutional access.",
    path: "/admin/users",
    permission: "users:read",
    icon: UsersRound,
    tone: "amber",
    group: "University Administration",
  },
  {
    title: ADMIN_TERMINOLOGY.auditTrail,
    description:
      "Review recorded institutional and administrative activity.",
    path: "/admin/audit-logs",
    permission: "audit_logs:read",
    icon: ClipboardList,
    tone: "slate",
    group: "University Administration",
  },
  {
    title: ADMIN_TERMINOLOGY.configuration,
    description: "Configure platform settings and workflows.",
    path: "/admin/settings",
    permission: "settings:read",
    icon: Settings2,
    tone: "blue",
    group: "University Administration",
  },
  {
    title: ADMIN_TERMINOLOGY.analytics,
    description: "Review available institutional reports.",
    path: "/admin/analytics",
    permission: "analytics:read",
    icon: Activity,
    tone: "green",
    group: "University Administration",
  },
  {
    title: ADMIN_TERMINOLOGY.roles,
    description:
      "Administer institutional roles and access permissions.",
    path: "/admin/roles",
    permission: "users:manage_roles",
    icon: ShieldCheck,
    tone: "violet",
    group: "University Administration",
  },
];

const groupOrder = [
  "Academic and Campus Services",
  "University Administration",
];

// ==========================================
// DASHBOARD COMPONENT
// ==========================================

export default function Dashboard() {
  const { user, hasPermission, logout } = useAuth();
  const [principalStats, setPrincipalStats] = useState(null);
  const [principalStatsError, setPrincipalStatsError] = useState("");
  const [academicWorkspace, setAcademicWorkspace] = useState(null);
  const [academicLoading, setAcademicLoading] = useState(false);
  const [academicError, setAcademicError] = useState("");
  const [attendanceOverview, setAttendanceOverview] = useState(null);
  const [attendanceError, setAttendanceError] = useState("");
  const [attendanceLoading, setAttendanceLoading] = useState(false);

  // Resolve assigned roles.
  const roles = Array.isArray(user?.roles)
    ? user.roles.map((role) => {
        if (typeof role === "string") return role.toLowerCase().replaceAll(" ", "_");
        if (role && typeof role === "object") {
          return String(role.slug || role.name || role.key || role.role || "").toLowerCase().replaceAll(" ", "_");
        }
        return "";
      }).filter(Boolean)
    : user?.role
      ? [String(user.role).toLowerCase().replaceAll(" ", "_")]
      : [];

  // Select the highest-priority role.
  const rolePriority = [
    "admin",
    "sqa_officer",
    "principal",
    "department_head",
    "anti_ragging_council",
    "event_coordinator",
    "teacher",
    "staff",
    "student",
  ];

  const primaryRole =
    rolePriority.find((role) => roles.includes(role)) ||
    roles[0] ||
    "student";

  useEffect(() => {
    if (primaryRole !== "principal") return;
    getPrincipalDashboardStats()
      .then((response) => setPrincipalStats(response.data || null))
      .catch((error) => setPrincipalStatsError(error.response?.data?.message || "Institutional statistics are unavailable right now."));
  }, [primaryRole]);

  useEffect(() => {
    if (!["student", "teacher", "department_head"].includes(primaryRole)) return;
    let cancelled = false;
    setAttendanceLoading(true);
    const load = primaryRole === "student" ? getMyAttendance : getAttendanceOverview;
    load()
      .then((response) => { if (!cancelled) setAttendanceOverview(response.data || null); })
      .catch((error) => { if (!cancelled) setAttendanceError(error.response?.data?.message || "Attendance statistics are unavailable right now."); })
      .finally(() => { if (!cancelled) setAttendanceLoading(false); });
    return () => { cancelled = true; };
  }, [primaryRole]);

  useEffect(() => {
    if (primaryRole !== "student" && primaryRole !== "teacher") return;
    let cancelled = false;
    setAcademicLoading(true);
    setAcademicError("");
    const load = primaryRole === "student" ? getMyAcademicRecords : getMyTeachingSubjects;
    load()
      .then((response) => {
        if (!cancelled) setAcademicWorkspace(response.data || null);
      })
      .catch((error) => {
        if (!cancelled) setAcademicError(error.response?.data?.message || "Your academic records are unavailable right now.");
      })
      .finally(() => {
        if (!cancelled) setAcademicLoading(false);
      });
    return () => { cancelled = true; };
  }, [primaryRole]);

  // ==========================================
  // ROLE-BASED DASHBOARD ROUTING
  // ==========================================

  if (primaryRole === "admin") {
    return <Navigate to="/admin/dashboard" replace />;
  }

  if (primaryRole === "sqa_officer") {
    return <Navigate to="/sqa/dashboard" replace />;
  }

  // ==========================================
  // USER INFORMATION
  // ==========================================

  const name =
    [user?.firstName, user?.lastName]
      .filter(Boolean)
      .join(" ") || "Campus member";

  const roleLabel =
    ROLE_LABELS[primaryRole] ||
    primaryRole.replaceAll("_", " ");

  const welcome = ROLE_WELCOME[primaryRole] || {
    title: `${roleLabel} Dashboard`,
    description:
      "Access the university services available to your account.",
  };

  const avatar = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // ==========================================
  // PERMISSION-BASED SERVICES
  // ==========================================

  const visibleServices = services.filter((service) =>
    hasPermission(service.permission) && !(primaryRole === "principal" && service.path === "/admin/users")
  );

  const groups = groupOrder
    .map((group) => ({
      group,
      items: visibleServices.filter(
        (service) => service.group === group
      ),
    }))
    .filter((section) => section.items.length > 0);

  // ==========================================
  // NAVIGATION
  // ==========================================

  return (
    <div className="university-home">

      <aside className="university-rail">

        <Link
          className="university-brand"
          to="/dashboard"
          aria-label="FixLoop home"
        >
          <span className="brand-mark">F</span>

          <span>
            <b>FixLoop</b>
            <small>UNIVERSITY SERVICES</small>
          </span>
        </Link>

        <div className="rail-divider" />

        <Link className="rail-link selected" to="/dashboard">
          <Activity size={18} />
          <span>{welcome.title}</span>
        </Link>

        {hasPermission("complaints:read") && (
          <Link className="rail-link" to="/complaints">
            <MessageSquareText size={18} />
            <span>{STUDENT_TERMINOLOGY.grievanceTracking}</span>
          </Link>
        )}

        {hasPermission("events:read") && (
          <Link className="rail-link" to="/admin/events">
            <CalendarDays size={18} />
            <span>{STUDENT_TERMINOLOGY.campusEvents}</span>
          </Link>
        )}

        {hasPermission("timetable:read") && (
          <Link className="rail-link" to="/timetable">
            <CalendarDays size={18} />
            <span>Timetable</span>
          </Link>
        )}

        {hasPermission("attendance:read") && (
          <Link className="rail-link" to="/attendance">
            <ClipboardList size={18} />
            <span>Attendance</span>
          </Link>
        )}

        <Link className="rail-link" to="/change-password"><LockKeyhole size={18} /><span>Change password</span></Link>

        <div className="rail-bottom">
          <button
            className="rail-link rail-signout"
            onClick={async () => {
              await logout();
              window.location.replace("/login");
            }}
          >
            <ArrowUpRight size={18} />
            <span>Sign out</span>
          </button>
        </div>

      </aside>

      {/* ======================================
          MAIN DASHBOARD
      ====================================== */}

      <main className="university-main">

        <header className="university-topbar">

          <div className="breadcrumb">
            University <span>/</span> {roleLabel}
          </div>

          <div className="topbar-user">
            <div className="topbar-avatar">{avatar}</div>

            <div>
              <b>{name}</b>
              <small>{roleLabel}</small>
            </div>
          </div>

        </header>

        {/* WELCOME SECTION */}

        <section className="welcome-block">

          <div>
            <div className="eyebrow">
              YOUR UNIVERSITY, ONE PLACE
            </div>

            <h1>
              Good day, {user?.firstName || "there"}.
            </h1>

            <p>{welcome.description}</p>
          </div>

          <div className="welcome-seal">
            <BookOpenCheck size={28} />

            <span>
              UNIVERSITY
              <br />
              ACCOUNT
            </span>
          </div>

        </section>

        {hasPermission("announcements:read") && <AnnouncementFeed />}

        {["student", "teacher", "department_head"].includes(primaryRole) && (
          <section className="role-academic-panel" aria-labelledby="dashboard-attendance-title">
            <div className="section-heading"><div><span className="section-kicker">ATTENDANCE</span><h2 id="dashboard-attendance-title">Attendance overview</h2></div><Link to="/attendance">Open attendance</Link></div>
            {attendanceLoading ? <p role="status">Loading attendance statistics…</p> : attendanceError ? <p role="alert">{attendanceError}</p> : <div className="dashboard-attendance-stats"><div><span>Attendance rate</span><strong>{attendanceOverview?.summary?.percentage ?? attendanceOverview?.percentage ?? "—"}{attendanceOverview?.summary?.percentage != null || attendanceOverview?.percentage != null ? "%" : ""}</strong></div><div><span>{primaryRole === "student" ? "Absent sessions" : "Class sessions"}</span><strong>{attendanceOverview?.summary?.absent ?? attendanceOverview?.sessions ?? "—"}</strong></div><div><span>{primaryRole === "student" ? "Sessions counted" : "Low-attendance students"}</span><strong>{attendanceOverview?.summary?.sessions ?? attendanceOverview?.lowAttendanceCount ?? "—"}</strong></div></div>}
          </section>
        )}

        {(primaryRole === "student" || primaryRole === "teacher") && (
          <section className="role-academic-panel" aria-labelledby="role-academic-title">
            <div className="section-heading">
              <div>
                <span className="section-kicker">ACADEMIC WORKSPACE</span>
                <h2 id="role-academic-title">{primaryRole === "student" ? "My studies" : "My teaching"}</h2>
              </div>
            </div>
            {academicLoading ? (
              <p role="status">Loading academic records…</p>
            ) : academicError ? (
              <p role="alert">{academicError}</p>
            ) : primaryRole === "student" ? (
              academicWorkspace?.profile ? (
                <>
                  <p>{academicWorkspace.profile.studentNumber} · {academicWorkspace.profile.department?.name || "Department not assigned"}</p>
                  {academicWorkspace.enrollments?.length ? academicWorkspace.enrollments.map((enrollment) => (
                    <article className="role-academic-row" key={enrollment._id}>
                      <strong>{enrollment.course?.name || "Course"}</strong>
                      <span>{enrollment.semester?.name || "Semester"} · {enrollment.academicYear?.name || "Academic year"}</span>
                    </article>
                  )) : <p>No enrollment records are available yet.</p>}
                  {!!academicWorkspace.subjects?.length && <div className="role-subject-list"><h3>Current subjects</h3>{academicWorkspace.subjects.map((subject) => <span key={subject._id}>{subject.code} · {subject.name}</span>)}</div>}
                </>
              ) : <p>No student profile is linked to this account yet.</p>
            ) : (
              academicWorkspace?.facultyProfile || academicWorkspace?.subjects?.length ? (
                <>
                  {academicWorkspace.facultyProfile ? <p>{academicWorkspace.facultyProfile.designation} · {academicWorkspace.facultyProfile.department?.name || "Department not assigned"}</p> : <p>Teaching assignments are available; a faculty profile is not linked to this account.</p>}
                  {academicWorkspace.subjects?.length ? academicWorkspace.subjects.map((subject) => {
                    const students = (academicWorkspace.enrollments || []).filter((enrollment) => String(enrollment.course?._id || enrollment.course) === String(subject.course?._id) && String(enrollment.semester?._id || enrollment.semester) === String(subject.semester?._id));
                    return <article className="role-academic-row" key={subject._id}><strong>{subject.code} · {subject.name}</strong><span>{subject.course?.name || "Course"} · {subject.semester?.name || "Semester"} · {students.length} enrolled students</span></article>;
                  }) : <p>No active subjects are assigned to you yet.</p>}
                </>
              ) : <p>No faculty profile is linked to this account yet.</p>
            )}
          </section>
        )}

        {primaryRole === "principal" && (
          <section className="institution-stats" aria-label="Institutional statistics">
            <div><span>STUDENTS</span><strong>{principalStats?.totalStudents ?? "—"}</strong></div>
            <div><span>ACTIVE STAFF</span><strong>{principalStats?.activeStaff ?? "—"}</strong></div>
            <div><span>ACTIVE DEPARTMENTS</span><strong>{principalStats?.activeDepartments ?? "—"}</strong></div>
            {principalStatsError && <p role="status">{principalStatsError}</p>}
          </section>
        )}

        {/* PERMISSION-BASED SERVICE SECTIONS */}

        {groups.length > 0 ? (
          groups.map((section) => (
            <section
              className="service-section"
              key={section.group}
            >

              <div className="section-heading">

                <div>
                  <span className="section-kicker">
                    FIXLOOP SERVICES
                  </span>

                  <h2>{section.group}</h2>
                </div>

                <span className="section-count">
                  {String(section.items.length).padStart(2, "0")} SERVICES
                </span>

              </div>

              <div className="service-grid">

                {section.items.map((service) => {
                  const Icon = service.icon;

                  return (
                    <Link
                      to={service.path}
                      className="service-card"
                      key={service.path}
                    >

                      <span
                        className={`service-icon ${service.tone}`}
                      >
                        <Icon size={20} />
                      </span>

                      <span className="service-arrow">
                        <ArrowUpRight size={17} />
                      </span>

                      <h3>{service.title}</h3>

                      <p>{service.description}</p>

                      <span className="service-open">
                        Open service
                        <span>→</span>
                      </span>

                    </Link>
                  );
                })}

              </div>

            </section>
          ))
        ) : (
          <section className="empty-services">
            <ShieldCheck size={25} />

            <h2>No services are assigned to this account</h2>

            <p>
              Contact your university administrator if you
              believe you should have access.
            </p>
          </section>
        )}

        {/* FOOTER */}

        <footer className="university-footer">
          <span>FixLoop · University Digital Services</span>
          <span>Signed in as {name}</span>
        </footer>

      </main>
    </div>
  );
}
