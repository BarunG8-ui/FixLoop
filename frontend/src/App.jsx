import { lazy, Suspense } from "react";
import {
  Navigate,
  Route,
  Routes,
  Link,
} from "react-router-dom";

import { useAuth } from "./context/AuthContext";

// ==========================================
// LAZY-LOADED COMPONENTS
// ==========================================

// Authentication
const Login = lazy(() => import("./pages/Login"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const StudentRegistration = lazy(() => import("./pages/StudentRegistration"));
const ChangePassword = lazy(() => import("./pages/ChangePassword"));

// Admin pages
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const UserManagement = lazy(() => import("./pages/admin/UserManagement"));
const RolesPermissions = lazy(() => import("./pages/admin/RolesPermissions"));
const Departments = lazy(() => import("./pages/admin/Departments"));
const StaffManagement = lazy(() => import("./pages/admin/StaffManagement"));
const EventsManagement = lazy(() => import("./pages/admin/EventsManagement"));
const AnnouncementsManagement = lazy(
  () => import("./pages/admin/AnnouncementsManagement")
);
const AuditLogs = lazy(() => import("./pages/admin/AuditLogs"));
const SystemSettings = lazy(() => import("./pages/admin/SystemSettings"));
const Analytics = lazy(() => import("./pages/admin/Analytics"));
const ComplaintsManagement = lazy(
  () => import("./pages/admin/ComplaintsManagement")
);
const AcademicCatalog = lazy(() => import("./pages/admin/AcademicCatalog"));
const Timetable = lazy(() => import("./pages/Timetable"));
const Attendance = lazy(() => import("./pages/Attendance"));

// General pages
const Complaints = lazy(() => import("./pages/Complaints"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const GrievancePortal = lazy(() => import("./pages/GrievancePortal"));
const AccountSetup = lazy(() => import("./pages/AccountSetup"));
const VerifyEmailChange = lazy(() => import("./pages/VerifyEmailChange"));

// SQA workspace
const SQALayout = lazy(() => import("./components/sqa/SQALayout"));
const SQADashboard = lazy(() => import("./pages/sqa/SQADashboard"));
const QualityAudits = lazy(() => import("./pages/sqa/QualityAudits"));
const AuditFindings = lazy(() => import("./pages/sqa/AuditFindings"));
const CorrectiveActions = lazy(
  () => import("./pages/sqa/CorrectiveActions")
);
const QualityReports = lazy(() => import("./pages/sqa/QualityReports"));

// ==========================================
// SHARED LOADING STATE
// ==========================================

function RouteLoading() {
  return (
    <main
      className="route-loading"
      role="status"
      aria-live="polite"
      aria-label="Loading page"
    >
      <div className="route-loading-spinner" aria-hidden="true" />
      <p>Loading FixLoop...</p>
    </main>
  );
}

// ==========================================
// ACCESS DENIED PAGE
// ==========================================

function AccessDenied() {
  return (
    <main className="access-denied-page">
      <section
        className="access-denied-card"
        role="alert"
        aria-labelledby="access-denied-title"
      >
        <h1>403</h1>
        <h2 id="access-denied-title">Access Denied</h2>
        <p>
          You do not have permission to access this page. Please contact your
          administrator if you believe you should have access.
        </p>
        <Link to="/dashboard">Return to Dashboard</Link>
      </section>
    </main>
  );
}

// ==========================================
// ROLE NORMALIZATION
// Supports role arrays containing either strings
// or objects such as { name: "admin" } / { slug: "admin" }.
// ==========================================

function getUserRoleSlugs(user) {
  if (!Array.isArray(user?.roles)) {
    return [];
  }

  return user.roles
    .map((role) => {
      if (typeof role === "string") {
        return role;
      }

      if (role && typeof role === "object") {
        return role.slug || role.name || role.key || role.role || "";
      }

      return "";
    })
    .filter(Boolean)
    .map((role) => role.toLowerCase());
}

// ==========================================
// PROTECTED ROUTE
// ==========================================

function ProtectedRoute({
  children,
  requiredPermission,
  requiredRole,
}) {
  const {
    user,
    isLoadingPermissions,
    hasPermission,
  } = useAuth();

  // Authentication is required.
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Do not evaluate permissions before they have loaded.
  if (isLoadingPermissions) {
    return <RouteLoading />;
  }

  // Fail closed if the permission API is unavailable.
  if (requiredPermission) {
    if (typeof hasPermission !== "function") {
      return <AccessDenied />;
    }

    if (!hasPermission(requiredPermission)) {
      return <AccessDenied />;
    }
  }

  // Optional role restriction. Permissions remain the primary
  // authorization mechanism for routes that do not specify a role.
  if (requiredRole) {
    const roles = getUserRoleSlugs(user);

    if (!roles.includes(requiredRole.toLowerCase())) {
      return <AccessDenied />;
    }
  }

  return children;
}

// ==========================================
// PUBLIC ROUTE
// ==========================================

function PublicRoute({ children }) {
  const { user, isLoadingPermissions } = useAuth();

  if (user && isLoadingPermissions) {
    return <RouteLoading />;
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

// ==========================================
// APPLICATION ROUTES
// ==========================================

function AppRoutes() {
  const { user } = useAuth();

  return (
    <Suspense fallback={<RouteLoading />}>
      <Routes>
        {/* ======================================
            PUBLIC / ACCOUNT ROUTES
        ====================================== */}

        <Route
          path="/grievance"
          element={<GrievancePortal />}
        />

        <Route
          path="/accept-invitation"
          element={<AccountSetup />}
        />

        <Route
          path="/reset-password"
          element={<AccountSetup reset />}
        />

        <Route
          path="/email-change/verify"
          element={<VerifyEmailChange />}
        />

        <Route
          path="/grievance/register"
          element={<Navigate to="/complaints" replace />}
        />

        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />

        <Route
          path="/verify-email"
          element={<VerifyEmail />}
        />

        <Route path="/register" element={<StudentRegistration />} />
        <Route path="/change-password" element={<ProtectedRoute><ChangePassword /></ProtectedRoute>} />

        {/* ======================================
            GENERAL / AUTHENTICATED ROUTES
        ====================================== */}

        <Route
          path="/"
          element={
            <Navigate
              to={user ? "/dashboard" : "/login"}
              replace
            />
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/grievance/track"
          element={
            <ProtectedRoute requiredPermission="complaints:read">
              <Complaints />
            </ProtectedRoute>
          }
        />

        <Route
          path="/complaints"
          element={
            <ProtectedRoute requiredPermission="complaints:read">
              <Complaints />
            </ProtectedRoute>
          }
        />

        {/* ======================================
            ADMIN ROOT
        ====================================== */}

        <Route
          path="/admin"
          element={<Navigate to="/admin/dashboard" replace />}
        />

        {/* ======================================
            ADMIN DASHBOARD
        ====================================== */}

        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute requiredPermission="dashboard:read">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* ======================================
            USER MANAGEMENT
        ====================================== */}

        <Route
          path="/admin/users"
          element={
            <ProtectedRoute requiredPermission="users:read">
              <UserManagement />
            </ProtectedRoute>
          }
        />

        {/* ======================================
            ROLES & PERMISSIONS
        ====================================== */}

        <Route
          path="/admin/roles"
          element={
            <ProtectedRoute requiredPermission="users:manage_roles">
              <RolesPermissions />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/roles-permissions"
          element={
            <ProtectedRoute requiredPermission="users:manage_roles">
              <RolesPermissions />
            </ProtectedRoute>
          }
        />

        {/* ======================================
            DEPARTMENTS
        ====================================== */}

        <Route
          path="/admin/departments"
          element={
            <ProtectedRoute requiredPermission="departments:read">
              <Departments />
            </ProtectedRoute>
          }
        />

        {/* ======================================
            STAFF MANAGEMENT
        ====================================== */}

        <Route
          path="/admin/staff"
          element={
            <ProtectedRoute requiredPermission="staff:read">
              <StaffManagement />
            </ProtectedRoute>
          }
        />

        {/* ======================================
            EVENTS & ANNOUNCEMENTS
        ====================================== */}

        <Route
          path="/admin/events"
          element={
            <ProtectedRoute requiredPermission="events:read">
              <EventsManagement />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/announcements"
          element={
            <ProtectedRoute requiredPermission="announcements:create">
              <AnnouncementsManagement />
            </ProtectedRoute>
          }
        />

        {/* ======================================
            COMPLAINT MANAGEMENT
        ====================================== */}

        <Route
          path="/admin/complaints"
          element={
            <ProtectedRoute requiredPermission="complaints:read">
              <ComplaintsManagement />
            </ProtectedRoute>
          }
        />

        {/* ======================================
            ANALYTICS
        ====================================== */}

        <Route
          path="/admin/analytics"
          element={
            <ProtectedRoute requiredPermission="analytics:read">
              <Analytics />
            </ProtectedRoute>
          }
        />

        {/* ======================================
            AUDIT LOGS
        ====================================== */}

        <Route
          path="/admin/audit-logs"
          element={
            <ProtectedRoute requiredPermission="audit_logs:read">
              <AuditLogs />
            </ProtectedRoute>
          }
        />

        {/* ======================================
            SYSTEM SETTINGS
        ====================================== */}

        <Route
          path="/admin/settings"
          element={
            <ProtectedRoute requiredPermission="settings:read">
              <SystemSettings />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/academics/:resource"
          element={
            <ProtectedRoute requiredPermission="academics:read">
              <AcademicCatalog />
            </ProtectedRoute>
          }
        />

        <Route
          path="/timetable"
          element={
            <ProtectedRoute requiredPermission="timetable:read">
              <Timetable />
            </ProtectedRoute>
          }
        />

        <Route
          path="/attendance"
          element={
            <ProtectedRoute requiredPermission="attendance:read">
              <Attendance />
            </ProtectedRoute>
          }
        />

        {/* ======================================
            SQA OFFICER WORKSPACE
        ====================================== */}

        <Route
          path="/sqa"
          element={
            <ProtectedRoute requiredPermission="sqa:read">
              <SQALayout />
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={<Navigate to="/sqa/dashboard" replace />}
          />

          <Route
            path="dashboard"
            element={<SQADashboard />}
          />

          <Route
            path="audits"
            element={<QualityAudits />}
          />

          <Route
            path="findings"
            element={
              <ProtectedRoute requiredPermission="sqa:audit">
                <AuditFindings />
              </ProtectedRoute>
            }
          />

          <Route
            path="corrective-actions"
            element={
              <ProtectedRoute requiredPermission="sqa:audit">
                <CorrectiveActions />
              </ProtectedRoute>
            }
          />

          <Route
            path="reports"
            element={
              <ProtectedRoute requiredPermission="sqa:reports">
                <QualityReports />
              </ProtectedRoute>
            }
          />
        </Route>

        {/* ======================================
            UNKNOWN ROUTES
        ====================================== */}

        <Route
          path="*"
          element={
            <Navigate
              to={user ? "/dashboard" : "/login"}
              replace
            />
          }
        />
      </Routes>
    </Suspense>
  );
}

// ==========================================
// MAIN APP
// ==========================================

function App() {
  return <AppRoutes />;
}

export default App;
