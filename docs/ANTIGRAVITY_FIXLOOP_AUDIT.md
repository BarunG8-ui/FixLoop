# FixLoop — Comprehensive Project Audit Report

**Project:** FixLoop (College / Institutional Management & Grievance Redressal System)  
**Repository Path:** `/Users/barunkumargupta/Desktop/FixLoop`  
**Audit Date:** 2026-12-11  
**Audit Scope:** Full-stack static code audit across backend (`backend/src/**`, `backend/scripts/**`), frontend (`frontend/src/**`), test suites (`backend/tests/**`, `frontend/src/utils/eventTime.test.js`), documentation (`docs/**`), and deployment configuration, plus read-only execution of frontend lint (`oxlint`) and non-database unit tests.  
**Audit Constraints Observed:** No existing files were modified, deleted, or renamed; no dependencies were installed; no database records were read or modified; no `.env` secrets were read or exposed.

---

## Executive Summary

FixLoop is **not yet a complete College Management System (CMS)**, nor is it production-ready. It is a focused **Institutional Governance, Grievance Redressal, Campus Events/Announcements, and Software Quality Assurance (SQA)** platform built on Node.js / Express 5 / Mongoose / Socket.IO (backend) and React 19 / Vite / React Router 7 (frontend).

The codebase shows strong architectural intent in **database-backed RBAC (`Role` + `requirePermission`)**, **grievance visibility scoping (`complaintAuthorization.service.js`)**, **anti-ragging isolation**, **idempotent complaint submission**, and **Socket.IO room-scoped notifications**. However, several **critical end-to-end workflows are broken**, **system configuration settings are un-enforced**, **key UI routes/flows are missing**, **several authorization & session gaps exist**, **SQA/Admin/Staff test coverage has major holes**, and **production deployment infrastructure is absent**.

### Verification Status & What Remains Unverified

| Check | Status | Notes |
| --- | --- | --- |
| Full static inspection of all backend & frontend source files | **Verified** | Directly read all models, routes, middleware, controllers, services, seeds, scripts, frontend pages, components, services, and tests. |
| Frontend lint (`cd frontend && npm run lint`) | **Verified (0 errors, 32 warnings)** | Ran `oxlint` across 47 files (`no-unused-vars`, `set-state-in-effect`, `exhaustive-deps` warnings). |
| Frontend unit test (`node --test src/utils/eventTime.test.js`) | **Verified (3/3 passing)** | Pure utility tests for `toEventTime` and `isEndTimeAfterStart`. |
| Backend unit tests (`cd backend && npm test`) | **Verified (50 passed, 7 skipped)** | All 50 unit tests passed; 7 DB integration tests were skipped because opt-in `*_INTEGRATION=1` flags were not set. |
| Live MongoDB integration tests (`authVerification`, `complaintApi`, `departmentApi`, `emailChange`, `eventAnnouncementApi`, `provisioningApi`, `rbacApi`) | **Unverified** | Not executed to avoid connecting to or mutating any database. |
| Live Express server startup, SMTP email delivery, Socket.IO runtime handshake, Vite production build (`dist/`), and interactive browser E2E flows | **Unverified** | Not executed under audit-only / no-write constraints. |

---

## 1. Architecture Overview

- **Backend (`backend/`)**: CommonJS Node.js app using `express@^5.3.0`, `mongoose@^9.13.1`, `jsonwebtoken@^9.0.3`, `bcryptjs@^3.0.3`, `socket.io@^4.8.4`, `nodemailer@^10.6.6`, `helmet@^8.3.0`, `cors@^2.8.6`, `express-rate-limit@^8.7.5`, `cookie-parser@^1.4.7`, `morgan@^1.12.1`.
  - Entrypoint: `backend/src/server.js` -> connects MongoDB, seeds default complaint categories & SLA policy, creates HTTP server, initializes Socket.IO, starts 1-hour SLA sweep `setInterval`, listens on `PORT || 5001`.
  - Express app: `backend/src/app.js` -> `helmet()`, `cors()`, `morgan()`, `express.json({ limit: "1mb" })`, `cookieParser()`, global `auditActivity` middleware, `/api` rate limiter (200 req / 15 min), `/api/health`, 14 route groups (with `/api/test` disabled when `NODE_ENV === "production"`), 404 & error handlers.
- **Frontend (`frontend/`)**: ES Module React 19 SPA using `vite@^8.4.0`, `react-router-dom@^7.18.7`, `axios@^1.21.1`, `socket.io-client@^4.8.4`, `lucide-react@^1.85.0`.
  - Entrypoint: `frontend/src/main.jsx` -> `BrowserRouter` -> `AuthProvider` -> `App.jsx` (lazy-loaded routes guarded by `ProtectedRoute` and `PublicRoute`).
- **Real-time (`Socket.IO`)**: `backend/src/config/socket.js` authenticates JWTs in `io.use`, verifies active user & `tokenVersion`, joins rooms `user:<id>`, `role:<role>`, and `department:<id>` (for `complaints:department_oversight`). Frontend connects in `AuthContext.jsx` via `frontend/src/services/socket.js`.
- **Roles (`USER_ROLES` in `backend/src/models/User.js`)**: `student`, `teacher`, `staff`, `principal`, `admin`, `anti_ragging_council`, `event_coordinator`, `department_head`, `sqa_officer`, plus custom roles creatable in `Role` collection.

---

## 2. Complete Feature Inventory & Classification

### 2.1 Implemented Features Inventory

1. **Authentication & Account Lifecycle**: JWT login, student self-registration API, student email verification API & page, invitation creation/resend/acceptance, password reset request & completion, Super Admin email change request & confirmation, `/me` profile read/update, session invalidation via `tokenVersion` (`POST /api/auth/logout`).
2. **RBAC & Permission Management**: 44 granular permissions (`backend/src/config/permissions.js`), MongoDB-backed `Role` model with canonical Super Admin protection (`Role.findCanonicalAdmin()`), custom role creation, role detail editing, role activation/deactivation, live permission matrix editor (`RolesPermissions.jsx`).
3. **User Administration**: Paginated search/filter by role/status/department, database-wide status & role distribution stats, institutional user invitation, invitation resend, user detail editing, role switching, account suspension/activation, per-user audit history (`UserManagement.jsx`, `adminUser.controller.js`).
4. **Department Management**: CRUD, case-insensitive uniqueness on `name` & `code`, department head eligibility & single-department assignment enforcement, department-scoped staff listing, deletion protection when linked to users/head/complaints/audits/events (`Departments.jsx`, `department.controller.js`).
5. **Faculty & Staff Directory**: Paginated/filtered listing (department-head scoped), staff creation, editing, and status toggling (`StaffManagement.jsx`, `staff.controller.js`).
6. **Campus Events**: Draft creation, edit, submit for approval, Principal/Admin approve or reject with reason, lifecycle transitions (`published` -> `ongoing` -> `completed` / `cancelled`), deletion, real-time notifications (`EventsManagement.jsx`, `event.controller.js`).
7. **Campus Announcements**: Draft creation, editing, role & department audience targeting, optional expiry, publishing, deletion, live Socket.IO feed (`AnnouncementsManagement.jsx`, `AnnouncementFeed.jsx`, `announcement.controller.js`).
8. **Grievance / Complaint Redressal**: Multi-step grievance submission with `Idempotency-Key`, dynamic categories, SLA working-day deadline calculation & holiday calendar, automated hourly SLA reminder & escalation sweep, confidential / anti-ragging workflow isolation, department-scoped & council-scoped assignment/oversight, status updates, clarification requests, resolution, rejection, closure, reopening, confidential internal remarks, grievant 24h cooldown reminders, departmental analytics, real-time Socket.IO updates (`Complaints.jsx`, `ComplaintsManagement.jsx`, `GrievancePortal.jsx`, `complaint.controller.js`).
9. **Software Quality Assurance (SQA)**: Quality audit CRUD (status lifecycle), finding creation & assignment to department teachers/staff, corrective action tracking, overdue highlighting, quality summary report & CSV export (`SQADashboard.jsx`, `QualityAudits.jsx`, `AuditFindings.jsx`, `CorrectiveActions.jsx`, `QualityReports.jsx`, `sqa.controller.js`).
10. **Governance, Audit Trail & Analytics**: Automatic write-method (`POST`/`PUT`/`PATCH`/`DELETE`) audit logging (`audit.middleware.js`) + explicit auth/user audit logs, filterable/searchable Audit Trail UI with detail modal (`AuditLogs.jsx`), Institutional Analytics dashboard with SVG trend charts and CSV export (`Analytics.jsx`).
11. **Dashboards & Settings**: Role-aware landing dashboard (`Dashboard.jsx`), Admin/Principal dashboards (`AdminDashboard.jsx`), System Settings CRUD (`SystemSettings.jsx`), API health status widget (`BackendStatus.jsx`).

---

### 2.2 Fully Working Features (Static + Unit-Test Verified; DB Flows Marked Where Unverified)

> Note: End-to-end persistence against a live MongoDB instance was **not executed** in this audit; "fully working" below reflects verified code paths with clean frontend-to-backend-to-model wiring and no structural blockers found in static analysis.

| Feature | Frontend | Backend | Verification |
| --- | --- | --- | --- |
| **JWT Login & Session Verification** | `Login.jsx`, `AuthContext.jsx` | `auth.controller.js` (`loginUser`, `getCurrentUser`), `auth.middleware.js` | Unit-tested middleware (`authorizationSecurity.test.js`); live login unverified. |
| **Password Reset Flow** | `Login.jsx` ("Forgot password?"), `AccountSetup.jsx` (`/reset-password`) | `auth.controller.js` (`requestPasswordReset`, `resetPassword`) | Static wiring verified (requires SMTP + `CLIENT_URL` + `emailVerified: true`). |
| **RBAC Role & Permission Management** | `RolesPermissions.jsx`, `permissionService.js` | `permission.controller.js`, `permission.middleware.js`, `Role.js` | Unit-tested (`authorizationSecurity.test.js`); live DB integration test skipped. |
| **Audit Trail Middleware & Viewer** | `AuditLogs.jsx` (except Sign Out button bug), `auditLogService.js` | `audit.middleware.js`, `auditLog.controller.js`, `AuditLog.js` | Middleware unit-tested (`auditLog.test.js`); controller query/UI unverified live. |
| **Announcements (Admin/Principal Create -> Publish -> Live Feed)** | `AnnouncementsManagement.jsx`, `AnnouncementFeed.jsx` | `announcement.controller.js`, `eventNotification.service.js` | Unit-tested notifications; live DB test skipped. |
| **Grievance Submission, Tracking, Assignment, Resolution, SLA, Analytics** | `Complaints.jsx`, `ComplaintsManagement.jsx` | `complaint.controller.js`, `complaintAuthorization.service.js`, `complaintSla.service.js` | Unit-tested auth scope, SLA math, realtime rooms; live DB test skipped. |
| **SQA Audit & Finding Management (for `sqa_officer` & `admin`)** | `SQADashboard.jsx`, `QualityAudits.jsx`, `AuditFindings.jsx`, `CorrectiveActions.jsx`, `QualityReports.jsx` | `sqa.controller.js`, `QualityAudit.js` | **Unverified at runtime** (0 automated tests for SQA!). |
| **Backend Health Check** | `BackendStatus.jsx`, `healthService.js` | `GET /api/health` in `app.js` | Static wiring verified. |

---

### 2.3 Partially Implemented Features

1. **System Settings (`SystemSetting.js`, `settings.controller.js`, `SystemSettings.jsx`)**:
   - **What works:** Admin can read/save institution info, registration toggles, security numbers, notification toggles, and `maintenanceMode` to MongoDB.
   - **What is unimplemented:** **None of these flags are enforced anywhere in the backend.** `auth.controller.js` never reads `SystemSetting`: `allowStudentRegistration` does not block `POST /api/auth/register`; `allowStaffRegistration` has no registration endpoint; `requireEmailVerification` is ignored (`loginUser` line 340 unconditionally requires `emailVerified === true`); `maxLoginAttempts` has no attempt counter or account lockout; `sessionTimeoutMinutes` is ignored (`JWT_EXPIRES_IN || "1d"` is used); `emailNotifications` / `systemNotifications` are never checked before sending emails/Socket.IO events; `maintenanceMode` explicitly notes on UI line 507 that it does not block access.
2. **Institutional Analytics (`analytics.controller.js`, `Analytics.jsx`)**:
   - **What works:** Date-range filtering (up to 366 days), user/department/event/audit counts, SVG trend lines, CSV export.
   - **What is incomplete:** `totalStaff` query (lines 125–136) **omits `sqa_officer`**, and the analytics module completely **excludes Complaint and SQA metrics** (which live in separate endpoints).
3. **Admin Dashboard (`AdminDashboard.jsx`, `adminDashboard.controller.js`)**:
   - **What works:** `totalUsers`, `totalStudents`, `activeStaff` (for Admin) and `totalStudents`, `activeStaff`, `activeDepartments` (for Principal).
   - **What is stubbed/incomplete:**
     - `"Pending Issues"` card (`AdminDashboard.jsx:143-148`) is hardcoded to `value: null` (renders `"—"`).
     - `"Platform Service Status"` (`AdminDashboard.jsx:342-373`) hardcodes `"Operational"`, `"Protected API"`, `"Connected"`, and `"Not verified"` for Real-time services instead of reading actual Socket.IO or health status.
     - `"Recent Administrative Activity"` (`AdminDashboard.jsx:391-400`) is a hardcoded empty-state placeholder claiming the audit logging module is not connected—despite `AuditLog` and `/api/audit-logs` existing.
     - `adminDashboard.controller.js` (`staffRoles`, lines 7–14 & 51–58) omits `sqa_officer`.
4. **Campus Events (`event.controller.js`, `EventsManagement.jsx`)**:
   - **What works:** Event creation, editing, submission, Principal/Admin approval & rejection, ongoing/completed/cancelled transitions, Socket.IO notifications.
   - **What is incomplete:** `Event` schema & UI collect `registrationRequired`, `registrationDeadline`, and `capacity`, **but there is no event registration / RSVP model, API, or student registration UI**. Also, `event_coordinator` cannot view/edit events where they are assigned as `coordinator` unless they are `createdBy`, and students/teachers are sent to `/admin/events` (with `AdminSidebar`) rather than a public/student campus events page.
5. **Super Admin Email Change (`auth.controller.js:882-1134`, `VerifyEmailChange.jsx`)**:
   - Backend `POST /api/auth/email-change/request` and `POST /api/auth/email-change/confirm` plus `/email-change/verify` frontend confirmation page exist, **but there is no UI anywhere to initiate an email change request**.
6. **Multi-Role & Custom Role Assignment (`UserManagement.jsx`, `StaffManagement.jsx`)**:
   - Backend `User.roles` supports arrays of any active `Role` (including custom roles). However, `UserManagement.jsx` (lines 20–30, 328–330) and `StaffManagement.jsx` (lines 14–19, `staff.controller.js:353-358`) **hardcode system role lists and overwrite `roles: [singleRole]`**, discarding secondary roles and preventing custom roles from being assigned in the UI.
7. **Grievance Clarification Workflow (`complaint.controller.js:1106-1124`)**:
   - Staff can move a grievance to `awaiting_clarification`, **but there is no endpoint or UI for the grievant to reply or upload clarification details**.
8. **Public Grievance Portal (`GrievancePortal.jsx`)**:
   - Renders static FAQ copy that explicitly states institutional contact details and approved policy text are not configured (lines 15, 29) instead of pulling from `SystemSetting` and `ComplaintSlaPolicy`.
9. **In-App Notifications**:
   - Real-time Socket.IO events render transient banners (`AnnouncementFeed.jsx`, `Complaints.jsx`, `ComplaintsManagement.jsx`), **but there is no persisted notification store, unread counter, or notification history**.

---

### 2.4 Broken Features

1. **Student Email Verification Link Flow (`/verify-email`) — BROKEN**:
   - `auth.controller.js:225` sends verification links to `${clientUrl}/verify-email?token=...`.
   - `frontend/src/pages/VerifyEmail.jsx` exists on disk, **but `frontend/src/App.jsx` never imports `VerifyEmail` and has no `/verify-email` `<Route>`**.
   - Visiting the email verification link hits the wildcard `<Route path="*">` (`App.jsx:494-501`) and redirects the user to `/login` without verifying their account.
2. **CLI-Provisioned Super Admin Login (`backend/scripts/createAdmin.js`) — BROKEN**:
   - `createAdmin.js:80` creates the Admin account with `emailVerified: false`.
   - `auth.controller.js:340` (`loginUser`) rejects login with `403 "Verify your email address before signing in"` whenever `!user.emailVerified`.
   - `auth.controller.js:692` (`verifyEmail`) filters `roles: "student"`, so an Admin created via `createAdmin.js` **can never verify their email or log in** (nor reset password via `requestPasswordReset`, which also requires `emailVerified: true`).
3. **Staff Accounts Created via Staff Management (`POST /api/staff`) — BROKEN LOGIN**:
   - `staff.controller.js:250-259` creates staff with schema default `emailVerified: false` and sends no verification email.
   - Because `loginUser` requires `emailVerified: true` and `verifyEmail` is restricted to `roles: "student"`, **staff created in `StaffManagement.jsx` cannot log in**.
4. **SQA Findings Visibility for Teachers & Staff (`sqa.controller.js:175-194`) — BROKEN**:
   - `listAudits` populates `findings.assignedTo` on line 178 (`"firstName lastName email"`), turning `finding.assignedTo` into a populated object.
   - Line 191 then filters findings for `teacher` / `staff` using `String(finding.assignedTo || "") === String(userId)`.
   - `String(populatedUserObject)` evaluates to `"[object Object]"`, which never equals `String(userId)`. **Teachers and staff always receive `findings: []`**—even for findings assigned to them! (Furthermore, if an `admin` or `sqa_officer` also holds the `teacher` role, line 187 strips their findings too.)
5. **Sign Out Button on `UserManagement.jsx` & `AuditLogs.jsx` — DEAD BUTTON**:
   - `AdminSidebar.jsx:219` binds `onClick={onLogout}`.
   - `UserManagement.jsx:356` and `AuditLogs.jsx:162` render `<AdminSidebar>` **without passing `onLogout`**, so clicking "Sign Out" on `/admin/users` or `/admin/audit-logs` does nothing.
6. **SQA Dashboard for `teacher`, `staff`, and `department_head` — 403 ERROR ON LOAD**:
   - `permissions.js` grants `sqa:read` to `department_head`, `teacher`, and `staff`, allowing them through `App.jsx:441` (`/sqa` -> `/sqa/dashboard`).
   - `SQADashboard.jsx:53` immediately calls `GET /api/sqa/reports`, which requires `sqa:reports` AND `canViewAllSqa` (`admin`, `sqa_officer`, `principal`), resulting in a guaranteed `403` error.
   - Meanwhile, `App.jsx:464, 473` gates `/sqa/findings` and `/sqa/corrective-actions` behind `sqa:audit`, leaving teachers/staff with no UI at all to update their assigned SQA findings (despite `sqa.routes.js:64-66` and `sqa.controller.js:561-570` explicitly permitting worker updates).
7. **Department Head Viewing Own Non-Departmental Complaints (`complaintAuthorization.service.js:72, 94-96`) — BROKEN**:
   - When `scope.canViewDepartment && !scope.canViewAll` (`departmentScoped`), `canAccessComplaint` requires `inDepartment` even for `submitter` (line 72), and `buildComplaintVisibilityFilter` omits `{ submittedBy: userId }` (lines 94–96). If a Department Head submits a general/unassigned (`department: null`) or cross-department grievance, **they are blocked from viewing their own submitted complaint**.
8. **`acceptInvitation` Update Pipeline Mismatch (`auth.controller.js:592-617`) — LATENT/SUSPECT**:
   - `User.findOneAndUpdate` is called with an update operator object `{ $set: ..., $unset: ..., $inc: ... }` alongside `{ updatePipeline: true }` (line 615) instead of an aggregation pipeline array `[{ $set: ... }]` (as used in `confirmEmailChange` line 1064). Depending on Mongoose 9 / MongoDB driver behavior with `updatePipeline: true` on non-arrays, this can fail or ignore pipeline semantics and bypass Mongoose validators (`runValidators` is omitted). *Unverified against live MongoDB in this audit.*

---

### 2.5 Missing Features (for a Complete College Management System)

- **Academic & Student Lifecycle Modules (completely absent):**
  - Admissions & Enrollment Management
  - Courses, Subjects, Syllabus & Batch/Semester Management
  - Timetable / Class Scheduling
  - Student & Faculty Attendance Tracking
  - Examinations, Marks Entry, Grading, GPA/CGPA & Transcripts
  - Fee Structure, Invoicing, Online Payment Integration & Receipts
  - Scholarship Management (note: `scholarship`, `admission`, `fee_refund`, `examinations_results` exist only as complaint categories!)
  - Library Management (catalog, issue/return, fines)
  - Hostel & Transport Management
  - Certificate & Document Requests (bonafide, TC, migration)
  - Student Information Profile & Application History
- **Missing Features in Existing Modules:**
  - **Student Self-Registration UI** (`/register` page & link from `/login`).
  - **Authenticated User Profile & Change-Password UI** (`PATCH /api/auth/me` has no frontend page; authenticated password change endpoint does not exist).
  - **Event Registration / RSVP / Capacity Enforcement / Check-In** (only metadata flags exist).
  - **Complaint File Attachments / Evidence Uploads** (no upload middleware or storage integration).
  - **Grievant Clarification Reply Endpoint & UI**.
  - **Email Notifications for Complaints, SLA Alerts, Events, Announcements, and SQA Findings** (`email.service.js` only handles auth/provisioning emails).
  - **Notification Inbox / History** (persistent read/unread notifications).
  - **Audit Log Export / Retention / Archiving**.
  - **Multi-Factor Authentication (2FA/MFA)** and **Refresh Token Rotation**.

---

## 3. Workflow Traces (Frontend -> Backend -> Database -> Response)

### Trace 1: Student Self-Registration & Email Verification
1. **Frontend:** *Gap* — `Login.jsx` has no registration form or link; no `/register` route exists in `App.jsx`.
2. **Backend (`POST /api/auth/register` -> `auth.controller.js:132`):** Validates `firstName`, `lastName`, `email`, `password`; checks duplicate email (`User.findOne`); generates 32-byte random token, stores SHA-256 hash (`emailVerificationTokenHash`), creates `User` with `roles: ["student"]`, `accountStatus: "active"`, `emailVerified: false`; sends email via `email.service.js` linking to `${CLIENT_URL}/verify-email?token=...`. (Ignores `SystemSetting.registration.allowStudentRegistration` and `requireEmailVerification`).
3. **Frontend Verification (`VerifyEmail.jsx`):** **BROKEN** — `App.jsx` has no `/verify-email` route, so clicking the emailed link redirects to `/login`.
4. **Backend (`POST /api/auth/verify-email` -> `auth.controller.js:672`):** Validates 43-char base64url token, atomically sets `emailVerified: true` and unsets `emailVerificationTokenHash` for `roles: "student"`.

### Trace 2: Institutional Invitation Provisioning
1. **Frontend (`UserManagement.jsx:165-196`):** Canonical Admin opens "Create institutional account" modal -> `POST /api/admin/users/invitations`.
2. **Backend (`adminUser.routes.js:26` -> `adminUser.controller.js:112`):** `authenticateUser` -> `requireCanonicalAdmin` -> `invitationLimiter` (20/hr) -> `requirePermission("users:create")` -> validates email, active `Role`, active `Department`, unique `institutionalId`; creates `User` (`accountStatus: "pending"`, `emailVerified: false`, random 48-byte password, `invitationTokenHash`, 72h expiry); writes `AuditLog` (`INVITATION_CREATED`); sends email with `/accept-invitation?token=...`; deletes pending user on email/audit failure.
3. **Frontend (`AccountSetup.jsx` at `/accept-invitation`):** User enters password -> `POST /api/auth/accept-invitation`.
4. **Backend (`auth.controller.js:538`):** Hashes password with bcrypt(12), updates user to `accountStatus: "active"`, `emailVerified: true`, increments `tokenVersion`, logs `INVITATION_ACCEPTED`, sends welcome email. *(Note `updatePipeline: true` bug risk on line 615).*

### Trace 3: Grievance Lifecycle, SLA & Real-Time Updates
1. **Frontend (`Complaints.jsx`):** Authenticated user with `complaints:create` completes 3-step form, generates `Idempotency-Key`, calls `POST /api/complaints`.
2. **Backend (`complaint.controller.js:98`):** Checks `Idempotency-Key` uniqueness (`{ submittedBy, submissionKey }`), validates active `ComplaintCategory`, enforces `stakeholderCategory` matches `req.user.roles`, sets `workflow: "anti_ragging"` & `isConfidential: true` for sensitive categories, calculates `dueAt` via `calculateComplaintDueAt` (working days minus weekend/holidays; `null` for `anti_ragging`), saves `Complaint`, emits `complaint:created` to `role:admin`, `role:principal` (unless anti-ragging), `role:anti_ragging_council` (if sensitive), `department:<id>` (if non-sensitive).
3. **Admin/Staff Triage (`ComplaintsManagement.jsx` -> `complaint.controller.js`):**
   - `GET /api/complaints` filters via `buildComplaintVisibilityFilter(scope, userId)`.
   - `PATCH /api/complaints/:id/assign` checks `authorizeComplaintRecord(..., { allowSubmitter: false })`, enforces `anti_ragging_council` for confidential cases and department membership for department-scoped cases, updates `assignedTo`/`department`/`status: "assigned"`, emits `complaint:assigned` & `complaint:updated`.
   - `PATCH /api/complaints/:id/status | resolve | reject | reopen | close`, `POST /api/complaints/:id/remarks | clarification`, `POST /api/complaints/:id/reminders` (24h submitter cooldown).
   - Hourly `runComplaintSlaSweep` (`server.js:33` -> `complaintSla.service.js`) atomically marks `reminderSentAt` / `escalatedAt` and emits `complaint:reminder` / `complaint:escalated`.

### Trace 4: Campus Events & Announcements
1. **Events:** Creator (`events:create`) drafts event (`POST /api/events`) -> submits (`PATCH /api/events/:id/submit`) -> Principal/Admin approves (`PATCH /api/events/:id/approve`) or rejects (`PATCH /api/events/:id/reject` with reason) -> Manager updates status (`ongoing`/`completed`/`cancelled`) -> `eventNotification.service.js` emits `event:approved` / `event:rejected` / `event:updated` to unique recipients via `user:<id>` rooms.
2. **Announcements:** Creator (`announcements:create`) drafts announcement -> Publisher (`announcements:publish`) publishes (`PATCH /api/announcements/:id/publish`) -> `emitAnnouncementNotification` targets matching `audienceRoles` and `department` active users -> `AnnouncementFeed.jsx` receives `announcement:published` / `announcement:updated` and reloads `GET /api/announcements/active`.

### Trace 5: SQA Audits & Findings
1. **Frontend (`QualityAudits.jsx` -> `AuditFindings.jsx` -> `CorrectiveActions.jsx` -> `QualityReports.jsx`):** SQA Officer creates audit (`POST /api/sqa/audits`), adds finding assigned to department teacher/staff (`POST /api/sqa/audits/:auditId/findings`), updates corrective action/status (`PATCH /api/sqa/audits/:auditId/findings/:findingId`), exports CSV report (`GET /api/sqa/reports`).
2. **Broken Worker Link:** Intended teacher/staff remediation loop fails at `sqa.controller.js:191` (populated `assignedTo` comparison always false) and at `App.jsx:464, 473` (`sqa:audit` blocks teachers/staff).

---

## 4. Frontend-to-Backend Integration Issues

| # | Location | Integration Mismatch / Bug |
| --- | --- | --- |
| 1 | `frontend/src/App.jsx` vs `VerifyEmail.jsx` & `auth.controller.js:225` | Missing `<Route path="/verify-email" element={<VerifyEmail />} />`. Student email verification links always redirect to `/login`. |
| 2 | `frontend/src/pages/Login.jsx` vs `auth.routes.js:63` | Backend `POST /api/auth/register` has no frontend registration page or UI trigger. |
| 3 | `frontend/src/context/AuthContext.jsx:77-89`, `Dashboard.jsx:319`, `StaffManagement.jsx:259`, `EventsManagement.jsx:366` | Frontend logout never calls `POST /api/auth/logout`, leaving active JWTs valid until expiry; `StaffManagement` and `EventsManagement` also skip `disconnectSocket()`. |
| 4 | `frontend/src/pages/admin/UserManagement.jsx:356`, `AuditLogs.jsx:162` | Both omit `onLogout` prop when rendering `<AdminSidebar>`, making the "Sign Out" button non-functional. |
| 5 | `frontend/src/pages/sqa/SQADashboard.jsx:53` vs `App.jsx:441` & `sqa.controller.js:673` | `/sqa/dashboard` only requires `sqa:read` in `App.jsx`, but `SQADashboard.jsx` calls `GET /api/sqa/reports` which requires `sqa:reports` + `admin`/`sqa_officer`/`principal`, causing 403 for `department_head`, `teacher`, `staff`. |
| 6 | `frontend/src/App.jsx:464, 473` & `SQALayout.jsx:75-80` | Gate `/sqa/findings` and `/sqa/corrective-actions` behind `sqa:audit`, locking out `teacher`/`staff` from updating assigned findings (which backend `sqa.routes.js:64` explicitly allows under `sqa:read`). |
| 7 | `frontend/src/pages/sqa/CorrectiveActions.jsx:266-273` | Always sends `dueDate` in `PATCH /sqa/audits/:auditId/findings/:findingId`; backend `sqa.controller.js:567` rejects `dueDate` from non-managers (`teacher`/`staff`). |
| 8 | `frontend/src/pages/sqa/QualityAudits.jsx:193, 522-545, 601` | Forces `department` selection and disables Create Audit if `departments.length === 0`, whereas backend `createAudit` permits `department: null`. Also lacks edit-audit modal and pagination beyond 100. |
| 9 | `frontend/src/pages/Dashboard.jsx:93, 310` vs `EventsManagement.jsx` | Routes students & teachers (`events:read`) into `/admin/events`, rendering `AdminSidebar` and admin layout, and failing to load department filter options (403 on `GET /departments` unless permitted, suppressed in `loadSupportingData`). |
| 10 | `frontend/src/pages/admin/AnnouncementsManagement.jsx:39` | Unconditionally calls `GET /departments` on mount; `event_coordinator` has `announcements:create` (can open page) without `departments:read`, triggering a 403. Also hides Edit for `published` announcements even though backend allows editing published announcements. |
| 11 | `frontend/src/pages/admin/Departments.jsx:118-120, 329-450` | Unconditionally calls `getEligibleDepartmentHeads()` (`departments:update`) and renders Create/Edit/Toggle/Delete buttons even for read-only roles (`principal`, `department_head`, `sqa_officer` have `departments:read`). Page stats also only count the current 10-item page. |
| 12 | `frontend/src/pages/admin/StaffManagement.jsx:14-19, 277, 448-467` | Renders Create/Edit/Status controls without checking `staff:create`/`staff:update`; restricts roles to 4 hardcoded values; overwrites multi-role arrays. |
| 13 | `frontend/src/pages/admin/ComplaintsManagement.jsx:1294, 1298` | Assignee dropdown doesn't pre-filter by `selectedComplaint.department` or `anti_ragging_council` for confidential cases, causing 400/403 from backend; shows "Add investigation note" on closed complaints where backend rejects it; top stat cards (Submitted/In Progress/Resolved/Rejected) count only the current 10-row page. |
| 14 | `frontend/src/pages/Complaints.jsx:69` & `ComplaintsManagement.jsx:336` | Include `selected` / `selectedComplaint` in Socket.IO `useEffect` dependency arrays, tearing down and re-registering all socket listeners on every complaint open/close. |
| 15 | `frontend/src/pages/Complaints.jsx:102` | `stakeholderCategory` `<select>` only provides options for `student`, `teacher`, `staff`, `admin`/`principal`/`department_head`. Users with only `event_coordinator`, `sqa_officer`, `anti_ragging_council`, or custom roles with `complaints:create` see an empty required dropdown and cannot proceed past Step 1. |
| 16 | `frontend/src/pages/admin/UserManagement.jsx:20-30, 328` | Hardcodes 9 role slugs (custom roles cannot be assigned or filtered) and replaces `roles` with `[nextRole]` instead of supporting multi-role assignment. No UI for `POST /api/auth/email-change/request`. |

---

## 5. Database & API Issues

1. **Duplicate / Inconsistent Role Middleware (`auth.middleware.js:126` vs `role.middleware.js:4`)**: Two separate `authorizeRoles` implementations exist. Neither checks `isActive` on `Role` for `admin` via `permission.middleware.js`'s `requireCanonicalAdmin` in `adminDashboard.routes.js` (though `role.middleware.js` does call `Role.findCanonicalAdmin()`).
2. **`sqa.controller.js` Bugs & Hardcoded Role Checks**:
   - Line 191: `String(finding.assignedTo || "") === String(userId)` compares populated `{ _id, firstName, ... }` to string -> always `false`.
   - Lines 35–39 (`isSqaManager`, `canViewAllSqa`): Check `req.user.roles` strings (`"admin"`, `"sqa_officer"`, `"principal"`) instead of DB-backed permissions or `Role.findCanonicalAdmin()`. A custom role granted `sqa:audit` passes `requirePermission("sqa:audit")` on `POST /api/sqa/audits/:auditId/findings`, then gets `403` inside `addFinding` (line 435).
   - `listSqaAssignees` (lines 65–66) & `addFinding` (lines 451–452) use case-insensitive regexes on `roles` and `accountStatus` (`/^teacher$/i`), preventing efficient MongoDB index utilization.
3. **`complaintAuthorization.service.js` Scope Edge Cases**:
   - Line 11–18: `getComplaintAccessScope` loads `Role.find({ name: { $in: roles }, isActive: true })` and sets `canViewAll: permissions.has("*") || permissions.has("complaints:oversight")` without checking `Role.findCanonicalAdmin()` or ignoring `"*"` on non-canonical roles.
   - Lines 72 & 94–96: `departmentScoped` denies a Department Head visibility into their own submitted complaints if `complaint.department` is `null` or belongs to another department.
4. **`complaint.controller.js` Issues**:
   - Dead code at lines 191–199 (checking `department` validity after line 128 already returned 400 if `department` is truthy).
   - `assignComplaint` (lines 557–568): If `complaint.department` is `null` and `req.body.department` is omitted, `resultingDepartment` is `undefined`, allowing assignment to any staff member while leaving `complaint.department` `null`.
   - Status/resolve/reject/reopen/clarification/close responses return unpopulated `complaint` documents (unlike `getComplaintById` and `assignComplaint`).
   - `getComplaintAnalytics` (line 1033) counts `resolved` only (`$eq: ["$status", "resolved"]`), excluding `closed` grievances from the resolved total.
5. **`event.controller.js` Issues**:
   - `validateEventDates` (line 118) uses `start.toDateString() === end.toDateString()`, which depends on server OS local timezone rather than UTC/institution timezone.
   - `deleteEvent` (lines 862–888) performs no ownership check (see Security section).
   - Non-managers in `getEvents` (line 277) cannot see `completed` events or events where they are `coordinator` (unless also `createdBy`).
6. **`staff.controller.js` Issues**:
   - `createStaff` (line 250) leaves `emailVerified: false` (broken login).
   - `updateStaff` (lines 329–345, 353–358) allows changing `email` without verification and overwrites `staff.roles = [role]`.
   - Line 61: `isDepartmentHead` checks `(req.user?.roles || []).includes("department_head")` without exempting canonical `admin` (unlike `department.controller.js:13`), so an Admin who also holds `department_head` gets restricted to headed departments on `/api/staff`.
7. **`auth.controller.js` Issues**:
   - `acceptInvitation` (line 615) passes `updatePipeline: true` with an update object `{ $set, $unset, $inc }` instead of a pipeline array.
   - `resetPassword` & `requestPasswordReset` require `emailVerified: true`, preventing unverified CLI-created admins or staff from using password reset to recover.
8. **`AuditLog` Unbounded Growth & `audit.middleware.js` Resource Parsing**:
   - `AuditLog.js` has no TTL index or retention mechanism; every authenticated `POST`/`PUT`/`PATCH`/`DELETE` across the platform inserts a document indefinitely.
   - `audit.middleware.js:50-62` derives `resource` and `resourceId` by finding the first non-ID and first ID path segment, which mislabels nested resources (e.g., `/api/sqa/audits/:auditId/findings/:findingId` records `resource: "sqa"`, `resourceId: auditId`).
9. **Backup Files & Empty Directories**:
   - Stale files committed in `backend/src/`: `config/permissions.js.bak`, `controllers/announcement.controller.js.backup`, `controllers/event.controller.js.backup`, `routes/announcement.routes.js.backup`.
   - Empty directories: `backend/src/utils`, `backend/src/validators`, `frontend/src/hooks`, `frontend/src/layouts`.

---

## 6. Authentication & Authorization Vulnerabilities

| Severity | Finding | Location & Details |
| --- | --- | --- |
| **CRITICAL** | **Privilege Escalation via Staff Management (`/api/staff`)** | `backend/src/routes/staff.routes.js:21-22` & `staff.controller.js:6`. Unlike `adminUser.routes.js` (which requires `requireCanonicalAdmin`), `POST /api/staff` and `PATCH /api/staff/:staffId` only require `staff:create` / `staff:update`, while `STAFF_ROLES` includes `"principal"`. Any custom role or non-admin granted `staff:create` or `staff:update` can create a `principal` user or elevate a `teacher` to `principal` (gaining `events:approve`, `announcements:publish`, `complaints:oversight`, `complaints:configure`, `analytics:read`). |
| **HIGH** | **Unauthorized Event Deletion by `event_coordinator`** | `backend/src/routes/event.routes.js:87-90`, `event.controller.js:862-888`, `permissions.js:129`. `event_coordinator` has `events:delete`, and `deleteEvent` has **no ownership check** (unlike `updateEvent`, `submitEventForApproval`, `updateEventStatus`). An `event_coordinator` can delete any event—including published/approved institutional events created by Admin or Principal. |
| **HIGH** | **JWTs Stored in `localStorage` + Server Sessions Not Invalidated on UI Logout** | `frontend/src/context/AuthContext.jsx:20, 77-89, 103`, `frontend/src/services/api.js:18`. Storing bearer JWTs in `localStorage` exposes sessions to XSS exfiltration (`cookie-parser` is installed in backend but unused). Additionally, frontend logout never calls `POST /api/auth/logout`, so stolen or logged-out tokens remain valid until JWT expiration (`1d`). |
| **HIGH** | **No Account Lockout / Brute-Force Protection Beyond Shared IP Limiter** | `auth.controller.js:290-377`, `auth.routes.js:48-57`, `app.js`. `SystemSetting.security.maxLoginAttempts` is never enforced. `credentialLimiter` (8 req / 15 min) is keyed by `req.ip` without `app.set("trust proxy", ...)`, which behind a reverse proxy groups all campus users into one IP bucket (allowing trivial DoS of login for the entire campus) or trusts spoofable headers depending on proxy setup. |
| **MEDIUM** | **Socket.IO Role Room Check Does Not Exclude Non-Canonical `admin` Role** | `backend/src/config/socket.js:61-65`. `Role.find({ name: { $in: user.roles || [] }, isActive: true })` does not filter out `name !== "admin"` before mapping `authorizedRoles`. If a non-canonical `"admin"` role record existed, the user would join `role:admin` even if `Role.findCanonicalAdmin()` returned `null`. Also, active Socket.IO connections are **not disconnected** when `tokenVersion` increments (logout, suspension, role change). |
| **MEDIUM** | **Non-Canonical Wildcard Trust in `complaintAuthorization.service.js`** | `backend/src/services/complaintAuthorization.service.js:11-18, 41`. Trusts `permissions.has("*")` from any active `Role` without verifying `Role.findCanonicalAdmin()`, unlike `permission.middleware.js:41-59`. |
| **MEDIUM** | **Unverified Email Update in `updateStaff`** | `backend/src/controllers/staff.controller.js:329-345`. Updating a staff member's email directly overwrites `staff.email` without resetting `emailVerified` or verifying ownership of the new address. |
| **MEDIUM** | **Weak Password Policy vs Documentation** | `backend/src/models/User.js:59`, `auth.controller.js:98-104`. Enforces only `length >= 8` (no complexity check, no breach check), contradicting `docs/phase-1b-account-provisioning.md` which documents 12+ characters. |
| **LOW** | **CSV Formula Injection in Client-Side Exports** | `frontend/src/pages/admin/Analytics.jsx:310-320`, `frontend/src/pages/sqa/QualityReports.jsx:235-245`. CSV cell quoting does not escape leading `=`, `+`, `-`, `@`, `\t`, `\r` characters. |
| **LOW** | **Unauthenticated Diagnostic / Health & Unbounded Global Limiter Details** | `app.js:136-149` exposes `environment` and DB status publicly (acceptable for health check, though no readiness/liveness split); `auditLog.controller.js` / `adminUser.controller.js` properly escape regexes against ReDoS. |

---

## 7. Missing Test Coverage

### Current Test Inventory
- **Backend (`backend/tests/`):** 57 test cases across 17 files:
  - **10 Unit Test Files (50 tests, all passing):** `auditLog.test.js` (3), `authorizationSecurity.test.js` (19), `complaintAuthorization.test.js` (9), `complaintModel.test.js` (1), `complaintRealtime.test.js` (4), `complaintSla.test.js` (2), `departmentModel.test.js` (3), `departmentTestDatabase.test.js` (3), `eventAnnouncementRealtime.test.js` (2), `eventWorkflow.test.js` (4).
  - **7 Integration Test Files (7 tests, all skipped by default):** `authVerification.integration.test.js`, `complaintApi.integration.test.js`, `departmentApi.integration.test.js`, `emailChange.integration.test.js`, `eventAnnouncementApi.integration.test.js`, `provisioningApi.integration.test.js`, `rbacApi.integration.test.js`.
- **Frontend (`frontend/`):** 1 unit test file (`src/utils/eventTime.test.js`, 3 tests passing).

### Critical Coverage Gaps
1. **Zero Tests for SQA Module (`sqa.controller.js`, `sqa.routes.js`, `QualityAudit.js`):** No unit or integration tests exist—directly explaining why the broken `listAudits` populated `assignedTo` filter went undetected.
2. **Zero Unit/Integration Tests for Staff CRUD (`staff.controller.js`):** Only partial coverage inside `departmentApi.integration.test.js`; `updateStaff`, `updateStaffStatus`, role overwrite, and staff login readiness are untested.
3. **Zero Tests for System Settings (`settings.controller.js`) & Institutional Analytics (`analytics.controller.js`) & Audit Log Querying (`auditLog.controller.js`) & Admin Dashboard Stats (`getDashboardStats`).**
4. **Zero Tests for Socket.IO Server (`config/socket.js`) & Email Service (`email.service.js`).**
5. **Zero Tests for Frontend Components, Pages, Routing (`App.jsx`), AuthContext, or E2E Flows** (Playwright / Vitest / React Testing Library are not installed)—which allowed the missing `/verify-email` route and missing `onLogout` props to ship unnoticed.
6. **Dangerous Integration Test Target URI Inconsistency:** 4 of the 7 integration tests (`complaintApi.integration.test.js`, `emailChange.integration.test.js`, `provisioningApi.integration.test.js`, `rbacApi.integration.test.js`) connect to `process.env.MONGODB_URI` (`backend/.env`) instead of requiring `MONGODB_TEST_URI` + `isolatedDatabaseName` as the newer 3 integration tests do.

---

## 8. Production Deployment Blockers

1. **Broken Onboarding & Initial Setup Flows:**
   - `App.jsx` lacks `/verify-email` route (students cannot verify emails).
   - `backend/scripts/createAdmin.js` sets `emailVerified: false` (initial Super Admin cannot log in).
   - `staff.controller.js` `createStaff` leaves `emailVerified: false` (staff created via UI cannot log in).
2. **Un-enforced Security & Operational Settings:**
   - `SystemSetting` (`maintenanceMode`, `maxLoginAttempts`, `sessionTimeoutMinutes`, `allowStudentRegistration`, `requireEmailVerification`) has no runtime enforcement.
3. **Critical Authorization Bugs:**
   - `staff:create`/`staff:update` privilege escalation to `principal`.
   - `event_coordinator` ability to delete any event via `DELETE /api/events/:id`.
   - Broken SQA findings visibility for teachers/staff.
4. **Missing Proxy & Network Hardening:**
   - `app.js` lacks `app.set("trust proxy", 1)` (breaks `express-rate-limit` and `AuditLog` client IP behind load balancers/reverse proxies).
   - `CORS` (`app.js:62` & `socket.js:13`) allows only a single `CLIENT_URL` string (no multi-origin support or strict startup validation—defaults to `http://localhost:5173` if unset).
5. **Missing Deployment, Build & Ops Infrastructure:**
   - No `Dockerfile`, `docker-compose.yml`, `.env.example` (backend or frontend), reverse-proxy config, or CI/CD test/build pipeline (`.github/` contains no CI workflow for linting/testing/building).
   - `backend/package.json` lacks `"engines": { "node": ">=20.0.0" }` (required by `nodemailer@^10.6.6`) and lacks lint/CI scripts.
   - `frontend/index.html` still has placeholder `<title>frontend</title>`.
6. **Process Lifecycle & Background Jobs:**
   - `server.js` runs `startServer()` unconditionally on import and executes `runComplaintSlaSweep` on an in-process 1-hour `setInterval` with no distributed lock/scheduler or `unhandledRejection`/`uncaughtException` handlers.
   - `AuditLog` has no TTL/archiving strategy.
7. **Repository Hygiene:**
   - Stale `.bak`/`.backup` files and empty directories in `src/`.
   - 4 integration tests target `MONGODB_URI` instead of `MONGODB_TEST_URI`.

---

## 9. Prioritized Roadmap to a Complete, Secure, Production-Ready CMS

### Phase 0 — Critical Security & Broken-Flow Fixes (Immediate / Pre-Staging Blockers)
1. **Fix Auth & Onboarding Blockers:**
   - Register `<Route path="/verify-email" element={<VerifyEmail />} />` in `frontend/src/App.jsx`, and add a Student Registration page/modal on `Login.jsx` wired to `POST /api/auth/register` (honoring `SystemSetting.registration.allowStudentRegistration`).
   - Update `backend/scripts/createAdmin.js` to set `emailVerified: true` (or prompt/verify), and fix `staff.controller.js` `createStaff` to either send an invitation flow or set `emailVerified: true` intentionally.
   - Fix `auth.controller.js:615` (`acceptInvitation`) to remove the mismatched `updatePipeline: true` on a non-array update (or convert to a proper aggregation pipeline) and add explicit integration verification.
2. **Close Critical Authorization & Session Vulnerabilities:**
   - Remove `"principal"` from `STAFF_ROLES` in `staff.controller.js` (or require `requireCanonicalAdmin` for creating/modifying `principal` accounts), and prevent `updateStaff` from overwriting multi-role arrays or silently changing verified emails.
   - Add ownership checks in `event.controller.js` `deleteEvent` (matching `canEditEvent`) so `event_coordinator` can only delete their own unapproved/draft events.
   - Wire `AuthContext.logout()` (and remove manual localStorage clears in `StaffManagement.jsx` & `EventsManagement.jsx`) to call `POST /api/auth/logout` before clearing client state; pass `onLogout` in `UserManagement.jsx` and `AuditLogs.jsx`.
   - Fix `socket.js` role-room lookup to exclude non-canonical `"admin"` roles and disconnect active sockets on `tokenVersion` bump / suspension / logout.
   - Fix `complaintAuthorization.service.js` to require `Role.findCanonicalAdmin()` for `"*"` and allow `department_head` to view their own submitted complaints regardless of department.
3. **Fix Broken SQA & UI Integrations:**
   - Fix `sqa.controller.js:191` to compare `String(finding.assignedTo?._id || finding.assignedTo || "") === String(userId)` and only filter for non-manager workers.
   - Align `App.jsx` / `SQALayout.jsx` / `SQADashboard.jsx` permissions so `department_head`, `teacher`, and `staff` do not hit 403 on `/sqa/dashboard` and can access a worker-scoped findings/corrective-actions view.
   - Check write permissions (`departments:create/update/delete`, `staff:create/update`, `departments:read`) in `Departments.jsx`, `StaffManagement.jsx`, `AnnouncementsManagement.jsx`, and `EventsManagement.jsx` before rendering action buttons or firing supporting API calls.

### Phase 1 — Security Hardening, Settings Enforcement & Test Parity (1–2 Weeks)
1. **Enforce `SystemSetting`:** Implement middleware/checks for `maintenanceMode`, `allowStudentRegistration`, `requireEmailVerification`, `maxLoginAttempts` (per-account lockout with backoff), `sessionTimeoutMinutes` (JWT expiry / inactivity), and notification toggles.
2. **Harden Sessions & Transport:** Add `app.set("trust proxy", 1)` (configurable via env), split auth rate limiters (login vs reset vs verification), enforce stronger password policy (12+ chars or complexity matching docs), consider migrating JWTs to `httpOnly; Secure; SameSite=Lax` cookies with CSRF tokens, and neutralize CSV formula injection in `Analytics.jsx` & `QualityReports.jsx`.
3. **Standardize Integration Tests & Add Missing Coverage:**
   - Migrate `complaintApi`, `emailChange`, `provisioningApi`, and `rbacApi` integration tests to strictly require `MONGODB_TEST_URI` + `isolatedDatabaseName`.
   - Add unit + integration tests for SQA, Staff, Settings, Analytics, AuditLogs, Socket.IO, and Email Service.
   - Add Vitest + React Testing Library smoke/integration tests for `App.jsx` routes, `AuthContext`, `Login`, `VerifyEmail`, `Complaints`, and SQA workflows.

### Phase 2 — UX Polish & Operational Completeness in Existing Modules (2–3 Weeks)
1. **Complete Dashboards & Profiles:** Wire `AdminDashboard.jsx` "Pending Issues", real-time Socket.IO status indicator, and "Recent Administrative Activity" to live backend endpoints; add an Authenticated User Profile & Change Password page (`/profile`) + Super Admin Email Change Request UI.
2. **Complete Existing Module Workflows:**
   - Create a dedicated student/campus Events view (separate from `AdminSidebar`) and implement Event Registration / RSVP / Capacity enforcement.
   - Add grievant clarification-response endpoint & UI, file attachment support (with MIME/size validation & safe storage), multi-role & custom-role assignment in `UserManagement.jsx`, and persisted In-App Notifications + email notifications for grievances/SLA/events.
   - Update `frontend/index.html` title, remove `.bak`/`.backup` files and empty folders, and resolve the 32 `oxlint` warnings.

### Phase 3 — Production Infrastructure & Deployment Readiness (1–2 Weeks)
1. **Containerization & CI/CD:** Add `backend/.env.example`, `frontend/.env.example`, `Dockerfile`s, `docker-compose.yml`, Nginx/reverse-proxy configuration, and GitHub Actions CI running `oxlint`, `vite build`, backend unit tests, and MongoDB-backed integration tests.
2. **Reliability & Observability:** Add `engines` (`node >= 20`) to `package.json`, structured logging, `unhandledRejection`/`uncaughtException` handlers, `AuditLog` TTL/archiving policy, and extract the hourly SLA sweep into an idempotent worker/cron or distributed-locked scheduler.

### Phase 4 — Core College Management System (ERP) Expansion (Long-Term Roadmap)
Build out the remaining institutional domains reserved in `docs/terminology-mapping.md` and `src/terminology.js`:
1. **Academic Core:** Academic Calendar, Courses & Curriculum, Faculty Course Mapping, Student Enrollment, Class Timetable.
2. **Student Academic Operations:** Attendance Tracking, Examinations & Marks/Gradebooks, Transcripts & Certificate Requests.
3. **Campus & Finance Services:** Fee Billing & Payment Gateway, Scholarships, Library Management, Hostel & Transport Management.
