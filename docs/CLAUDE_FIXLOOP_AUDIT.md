# FixLoop Project Audit

**Audit date:** 2026-12-11  
**Scope:** Read-only inspection of the React/Vite frontend, Express/Mongoose backend, routes, models, middleware, services, tests, and deployment files. No application source or database records were changed.  
**Confidence note:** Findings below come from static tracing and the safe test subset listed at the end. No live MongoDB, SMTP, browser session, or deployed environment was exercised, so runtime behavior that depends on those services is not certified.

## Revalidation addendum — 2026-12-11

The following classification summarizes the state of each implemented product area. “Partial” means the core workflow exists but has material gaps in enforcement, coverage, or operational readiness.

| Module | Frontend | Backend | Model | Connected/API | Authorization and validation | States/tests | Readiness |
|---|---|---|---|---|---|---|---|
| Login, account setup, verification, reset | Implemented | Implemented | User | Connected | JWT/session checks and input validation; settings policy is not enforced | Loading/errors present; auth integration is opt-in | Partial |
| Roles and permissions | Implemented | Implemented | Role | Connected | Database-backed permissions; role-name checks can drift in some controllers | Unit tests cover core boundaries; endpoint matrix incomplete | Partial |
| User and staff administration | Implemented | Implemented | User | Connected | Route permissions present; sensitive Principal assignment now restricted to canonical Admin | UI states present; DB integration opt-in | Partial |
| Departments | Implemented | Implemented | Department | Connected | Scope and head assignment checks present | Model and isolated integration coverage exist | Partial |
| Events | Implemented | Implemented | Event | Connected | Route permission present; coordinator delete now checks ownership and lifecycle state | Workflow and API tests exist; integration opt-in | Partial |
| Announcements | Implemented | Implemented | Announcement | Connected | Audience filtering and publish permissions present | Realtime/workflow tests exist; integration opt-in | Partial |
| Complaints | Implemented | Implemented | Complaint, category, SLA policy | Connected | Sensitive and department scope enforced; attachment evidence absent | Unit tests and opt-in API tests exist | Partial |
| SQA audits/findings/actions | Implemented | Implemented | QualityAudit | Connected | Scope checks exist; role-name and permission policy can diverge; populated assignee matching corrected | No dedicated SQA tests; UI/API behavior has 403 gaps | Partial |
| Analytics, dashboards, audit logs | Implemented | Implemented | AuditLog and domain models | Connected | Permission-gated; audit coverage and tamper resistance incomplete | Limited unit coverage; no complete export/API matrix | Partial |
| System settings | Implemented | Implemented | SystemSetting | Connected for storage | Admin-gated, but several stored controls are not enforced at runtime | UI has save/loading states; settings enforcement tests absent | Broken / security fix required |
| Notifications and realtime | Partial | Partial | No durable notification model | Socket events connected | Socket JWT checked; existing sessions are not actively revoked | Unit tests cover event routing; no persistence or delivery states | Partial |
| Academic records, admissions, enrollment, attendance, grades, finance, library, hostel, transport | Missing | Missing | Missing | Missing | Missing | Missing | Missing |

In this revalidation, source review also confirmed there is no repository metadata at the workspace root, `.env` values were not disclosed, and no live database or mail service was contacted. Applied fixes are listed under the final test evidence.

## Executive summary

FixLoop contains a substantial, connected campus administration and grievance application. Implemented areas include account setup and verification, role permissions, user/staff and department administration, event approval, announcements, complaint lifecycle and SLA handling, quality audits/corrective actions, analytics, and audit logs. Frontend pages generally call matching API services and backend routes, and backend models persist the core records.

It is **not yet a complete College Management System**. The repository has no academic records, course/catalog, enrollment, timetable, attendance, examination/grade, fee/payment, library, hostel, or transport modules. Current “student services” are primarily grievances, campus events, and announcements. Production readiness is also blocked by settings that are persisted but not enforced, security and correctness issues listed below, unrun database integration tests, and absent deployment/CI configuration.

At a glance:

- **Implemented and connected:** Auth flows, RBAC, departments/staff, events, announcements, complaints, SQA, reporting, audit logs, basic admin dashboards.
- **Partially implemented:** Notifications (transient Socket.IO events only), settings, login/session policy, SQA/report exports, audit coverage, registration controls, admin role dashboards.
- **High-priority broken/security findings:** Advertised System Settings are persisted but are not applied to several runtime controls (registration, maintenance mode, session timeout, notification preferences, and configured login attempts). No confirmed route-level authorization bypass was identified in the safe static/unit-test scope; remaining coverage gaps are called out below.

## Architecture and data flow

```text
React pages
  -> frontend/src/services/* (Axios; VITE_API_URL; bearer token from localStorage)
  -> Express routes (/api/*)
  -> authentication + database-backed permission middleware
  -> controllers and domain services
  -> Mongoose models and MongoDB
  -> JSON response to page; selected changes also emit Socket.IO events
```

The backend mounts auth, permissions, departments, staff, events, announcements, admin users/dashboard, audit logs, settings, analytics, complaints, and SQA routes in `backend/src/app.js`. Socket.IO authenticates a JWT and joins user, role, and department rooms. The frontend has a single Axios client and a shared socket client. A persistent notification inbox, delivery/read state, push notifications, and general email notifications are absent.

## Module-by-module findings

### Frontend, routing, and dashboards

- **Implemented:** Lazy-loaded routes for login/account setup/email verification, general dashboard, complaints, admin modules, and SQA workspace. `ProtectedRoute` checks authentication and API-loaded permissions; dashboard/sidebar links are permission filtered.
- **Working evidence:** Routes/services align for listed admin/SQA modules. Safe frontend event-time utility tests passed. Static route trace reaches matching backend paths.
- **Partial/broken:** General dashboard is a role-aware service launcher rather than an academic/student portal. Navigation controls visibility only; backend must remain the source of authorization. Role checks in dashboard display derive a primary role from a client-side user snapshot.
- **Missing:** Student academic portal, faculty teaching workflow, academic calendar, enrollment, attendance, grades, fees, library, hostel, transport, and admissions management.
- **Untested:** No component, route, browser/E2E, accessibility, or end-to-end frontend API tests were found. Only `eventTime.test.js` is a frontend test.
- **Connections:** Current modules mostly connect through dedicated services. The “notifications” area is a refreshable announcement feed plus transient socket notices, not a durable notification center.

### Authentication, account lifecycle, JWT

- **Implemented:** Student self-registration with verification email, login, current user/profile, logout/session version, staff invitation/acceptance, email verification, password reset, and canonical-admin email change. Passwords are bcrypt hashed; token hashes are stored for one-time links; JWT issuer/audience/algorithm are checked.
- **Working evidence:** Authentication and account lifecycle integration test files exist; auth middleware checks active account and `tokenVersion`. Password and token fields are excluded from JSON. Static inspection confirms rate limiting on credential endpoints.
- **Partial:** Authentication uses a bearer token in browser `localStorage`, so an XSS flaw can expose an active token. JWT lifetime is one day by default; configured settings’ session timeout is not incorporated. Logout invalidates the token version in the controller but existing socket connections are not visibly force-disconnected on version change.
- **Broken/misleading:** Public registration does not consult `registration.allowStudentRegistration` or `registration.requireEmailVerification`; registration always requires email configuration, sends verification, and creates active-but-unverified student accounts. `allowStaffRegistration` is not used by the inspected registration handler (staff provisioning is invitation-based).
- **Missing:** MFA, SSO/federation, password policy beyond length, account lockout driven by system settings, self-service account recovery verification beyond reset token, and deployment-level secret rotation documentation.
- **Untested:** No live email provider flow was run; SMTP configuration and inbox delivery are unverified. Integration suites were not run without a dedicated test DB.
- **Connections:** `Login` and account setup pages call auth endpoints through Axios; successful login stores token/user in AuthContext, fetches `/permissions/me`, then opens a JWT-authenticated socket.

### Roles, permissions, and authorization

- **Implemented:** Permission catalogue and default role-permission definitions; DB-backed `Role` records; active-role checks; canonical Admin wildcard invariant; permission editor; route-level backend authorization; restricted admin user routes.
- **Working evidence:** Authorization unit tests passed, including canonical Admin failure cases, explicit permissions, inactive roles, and role boundaries. `requirePermission` ignores wildcard grants from custom roles.
- **Partial:** Authorization rules are distributed among route middleware, controllers, and service-level scope logic. `User.roles` stores strings and does not establish a database reference to Role records; role lifecycle changes and stale assignments need operational reconciliation. Dashboard authorization behavior may differ from actual server filters unless every controller is checked.
- **High risk to verify/fix:** Several controllers use role-name checks internally (for example SQA `hasRole`) alongside route permissions, creating two authorization sources that can drift for database-customized roles. Audit each such intersection before production.
- **Missing:** Automated authorization matrix coverage for every endpoint and every role, central policy documentation, and a supported permission migration/versioning mechanism.
- **Untested:** Existing unit tests cover important RBAC boundaries, but endpoint coverage is incomplete and DB integration suites were not run.
- **Connections:** `AuthContext` calls `/permissions/me`; pages use `hasPermission`; backend route middleware checks effective DB roles. Frontend checks are UX only.

### Users, staff, departments, and admin management

- **Implemented:** User invitation/resend, search/list/detail/activity, status and role management; separate staff listing/edit/status; department create/read/update/delete, head assignment validation, department staff; admin and principal aggregate dashboards.
- **Working evidence:** Provisioning and department API/model test suites exist; department integration test uses a guarded isolated test DB design. Route/service mappings align.
- **Partial:** User creation for staff is represented by invitations and a separate direct staff controller. The split can produce inconsistent provisioning behavior unless both flows are tested together. Dashboard counts are narrow counts, not institutional operational dashboards.
- **Missing:** Student information profile beyond account identity, enrollment records, guardians, advising, cohort/program structure, and bulk import/export.
- **Untested:** No live user workflows were run; pagination, duplicate races, mail delivery, deactivation effects, and department deletion constraints remain unverified at runtime.
- **Connections:** UserManagement and StaffManagement call their respective services; Department pages call departments service; these persist through User/Department models. Department references are used in complaints, events, announcements, and quality audits.

### MongoDB models and relationships

- **Implemented:** `User`, `Role`, `Department`, `Event`, `Announcement`, `Complaint`, `ComplaintCategory`, `ComplaintSlaPolicy`, `QualityAudit`, `AuditLog`, and `SystemSetting`; refs link users/departments to domain records. Useful unique/query indexes exist for common identifiers and filters.
- **Working evidence:** Model unit tests validate department and complaint invariants; static schema tracing shows Mongoose persistence.
- **Partial:** Relationships are ObjectId refs but not database-enforced foreign keys; deletion constraints are controller-managed. Role assignment is string-based. No explicit migrations/schema versioning or transaction strategy is apparent. Concurrent multi-document workflows can leave partial state.
- **Missing:** Academic-domain models and retention/archive policy for institutional and sensitive complaint data.
- **Untested:** No schema/index verification against a production-like MongoDB deployment; index creation and migration behavior unknown.
- **Connections:** Controllers populate references for frontend displays; models do not themselves guarantee referenced records remain valid.

### Complaints / grievance management

- **Implemented:** Authenticated submission, idempotency key, categorization, confidential/anti-ragging flags, assignment, department scoping, status changes, resolution/rejection, clarification, internal remarks, reminders, closure/reopen, history, analytics, SLA policy, scheduled reminder/escalation sweep, scoped Socket.IO updates.
- **Working evidence:** Complaint auth/model/realtime/SLA unit tests passed. Integration test files cover complaint APIs and realtime. Access-scope service explicitly limits submitters, assignees, department oversight, sensitive oversight, and anti-ragging access.
- **Partial:** SLA engine is an in-process hourly timer; multiple server replicas can race (some operations use conditional claims, but deployment-level singleton/lease behavior is absent). Real-time events are not durable and clients must recover by refetch. Email delivery does not appear wired to complaint events.
- **Missing:** Attachments/evidence upload, formal appeal/escalation case process beyond automated SLA flag, configurable retention/redaction, and durable notifications. No guardian or external complainant account tracking.
- **Untested:** Complaint integration tests not run; no SMTP or multi-instance SLA testing.
- **Connections:** `Complaints`/`ComplaintsManagement` call `complaintService`; controller persists `Complaint`, calls authorization/SLA helpers, and emits events. Student portal and admin workspace are connected; Socket.IO client refreshes affected records.

### Events and announcements

- **Implemented:** Event create/edit/submit/approve/reject/status/delete workflow; coordinator and department references; announcements with audience roles/departments, publish/expiry, and active feed; event/announcement socket notices.
- **Working evidence:** Event workflow and event/announcement realtime unit tests passed; API integration test files exist.
- **High risk finding:** The event list/detail controller must be reviewed for visibility policy. Route middleware only requires `events:read`, and event records include draft, pending, rejected, cancelled, and published states. The current implementation has role and filter logic, but there is no complete endpoint authorization matrix proving each role only sees intended states; test this explicitly before release.
- **Partial:** Socket notification delivery is transient; event participation/registration is represented by event fields but no registration model, capacity enforcement, attendee list, or check-in workflow exists. Event lifecycle has no visible background status transition scheduler.
- **Missing:** Calendar subscription, participant registration, attendance, venue/resource conflict management, and durable notification history.
- **Untested:** API integration tests not run against isolated MongoDB; no browser testing.
- **Connections:** Admin event/announcement pages use matching services/routes/controllers/models. Active feed queries published announcements by user role/department; socket events trigger refresh/notice.

### SQA, audits, findings, corrective actions, reports

- **Implemented:** Audit records with department/scope/status, findings with severity/assignment/due date/corrective action/status, assignee filtering, report aggregation, dashboard/audits/findings/actions/report pages.
- **Working evidence:** Static service mapping connects SQA pages to `/api/sqa`; report UI has CSV export; route and controller include scope checks.
- **Partial:** SQA authorization combines route permission with controller role-name checks, so custom role grants may not map cleanly to controller access. “Quality report” is an aggregate in-app response, not a formal controlled report/document workflow. No SQA-specific test file found.
- **Potentially broken permission UX:** `/audits/:auditId/findings/:findingId` is routed with `sqa:read`; controller allows assigned workers to update their own finding’s status/action while managers can update fields. This may be intentional, but update access is broader than the route permission name suggests and needs documented/verified policy.
- **Missing:** Evidence attachments, audit templates/checklists, immutable sign-off, CAPA approval/verification, due-date reminders, and report archival/signature.
- **Untested:** No dedicated SQA tests; database behavior and role-boundary cases unverified.
- **Connections:** SQA UI calls endpoints and uses Department API for filters; `QualityAudit` embeds findings, references User/Department; report aggregation reads these records.

### Notifications and Socket.IO

- **Implemented:** JWT-authenticated socket handshake, user/role/department rooms, targeted complaint updates, event/announcement notices, frontend event subscriptions and refreshes.
- **Working evidence:** Complaint and announcement/event realtime unit tests passed for routing and deduplication payload IDs.
- **Partial:** Events are emitted only while server/socket is available; no persistent queue, inbox, read/unread state, retries, cross-instance adapter, or monitoring. Email service exists for account workflows only. Notification toggles in System Settings are not consulted by these emitters or email service.
- **Missing:** Durable notification center, delivery records, push/SMS integrations, user preferences, and production Socket.IO adapter for horizontal scale.
- **Untested:** No live browser/socket test, reconnect/session-revocation test, or multi-process test.
- **Connections:** AuthContext connects socket; complaint pages subscribe to complaint events; AnnouncementFeed subscribes to announcement/event notices. Some event notices only display a toast-like notice and do not update an event list.

### Reports, analytics, audit logs

- **Implemented:** Admin/principal aggregate counts, analytics endpoint, audit log listing/search/filter/pagination, write-activity middleware, explicit auth/user audit writes, SQA and complaint analytics.
- **Working evidence:** Audit middleware tests passed for successful authenticated mutations and skipping failures/recursive audit reads. Safe unit subset passed.
- **Partial:** Generic audit middleware records only successful authenticated write requests; system-generated SLA changes, some internal state changes, reads, and socket actions are not covered unless explicitly recorded. Some controllers write separate audit rows, so duplicate or inconsistent attribution should be checked. Audit logs are mutable at DB level and do not have tamper-evident storage/retention controls.
- **Missing:** Scheduled report delivery, export formats beyond SQA CSV, saved reports, immutable audit archive, and explicit retention/access monitoring.
- **Untested:** No complete route-by-route audit completeness test, no export tests, and no runtime analytics validation against representative data.
- **Connections:** UI filters map to query params and `AuditLog`; analytics queries User/Department/Event/AuditLog; complaint/SQA report controllers query domain models.

### System settings (verified functional gap)

- **Implemented:** Admin UI and API persist institution contact data, registration flags, security values, notification toggles, and maintenance mode in `SystemSetting`.
- **Broken / stored but unused:** Static reference search shows runtime reads only in the settings controller and UI. Registration handlers do not read `allowStudentRegistration`, `allowStaffRegistration`, or `requireEmailVerification`; auth middleware/JWT do not apply `sessionTimeoutMinutes`; login rate limit is a fixed endpoint limiter rather than `maxLoginAttempts`; middleware does not enforce `maintenanceMode`; email/realtime services do not read `emailNotifications` or `systemNotifications`. These controls currently present as operational settings but do not control the corresponding behavior.
- **Untested:** No settings enforcement tests.
- **Connections:** UI <-> settings API/model works as storage, but API/model settings are not connected to affected runtime subsystems.

### API and backend security baseline

- **Implemented:** Helmet, CORS allow-origin configuration, JSON body limit, API-wide and auth-specific rate limiting, error handler, production removal of test routes, input checks, scoped complaint access.
- **Partial:** CORS defaults to localhost if `CLIENT_URL` is absent; deployment must explicitly configure it. Development errors are logged with details. `auditActivity` stores request IP/user agent. User data and complaint confidentiality need operational data handling policies. In-process timers and sockets are not multi-instance safe without shared infrastructure.
- **Needs verification:** Review all list/detail endpoints for object-level access and all sensitive fields returned in JSON. Build a generated RBAC/IDOR test matrix. The existing isolated tests are useful but incomplete.
- **Missing:** CI pipeline, dependency scanning, static analysis enforcement, production deployment manifests, secret rotation/backup/restore documentation, observability/alerting, and load/security test configuration.

### Tests and deployment

- **Tests present:** Backend `node:test` unit tests for authorization, complaints, audit logging, event workflow/realtime, department model, plus API integration test suites for auth, RBAC, provisioning, department, complaints, events/announcements, and email change. Frontend has one Node test file for event-time parsing.
- **Executed safely:** 50 backend unit tests passed; 3 frontend event-time tests passed. No source or DB state was changed by these tests.
- **Not run:** Mongo-backed integration suites. Several explicitly require `MONGODB_TEST_URI`; some legacy integration tests reference `MONGODB_URI`, so they need review to ensure they cannot target a developer/production database before execution. No dedicated SQA test suite.
- **Deployment inventory:** No Dockerfile, compose file, Procfile, CI workflow, or Vercel/Netlify/render manifest found in the project files inspected. Backend has start/dev/test scripts; frontend has dev/build/lint/preview scripts. This means deployability and production environment configuration are not reproducible from the repository.
- **Build/lint:** Not run because build can create artifacts and audit was constrained to read-only project inspection; test commands were limited to known non-DB suites.

## Important workflow traces

### Login and protected access

1. Login page posts email/password through Axios to `/auth/login`.
2. Controller loads password hash, checks bcrypt, active status, and email verification; creates issuer/audience-constrained JWT and updates last login.
3. Frontend stores token and user in localStorage/AuthContext, loads `/permissions/me`.
4. `ProtectedRoute` checks permissions for navigation; Axios sends bearer token on API calls.
5. Backend `authenticateUser` verifies JWT and DB user/session version; route permission middleware loads active Role records and authorizes.
6. AuthContext also opens Socket.IO; server repeats JWT/user/status/version and role lookup before room join.

**Gaps:** localStorage exposure risk; settings-based session policy is unused; live email/token/socket-revocation behavior was not exercised.

### Complaint submission and handling

1. Student complaint page calls `createComplaint`, optionally with `Idempotency-Key`.
2. `/api/complaints` applies bearer auth and `complaints:create` permission.
3. Controller validates payload/category/stakeholder, derives submitter from authenticated user, computes due date, stores complaint/history, and emits scoped realtime event.
4. Query/access service builds record visibility by ownership, assignment, department and sensitivity permissions.
5. Staff/admin page lists and opens complaint through the same service; mutating routes enforce permission plus record-level checks, append history, persist, and emit participant/scoped updates.
6. Hourly in-process SLA sweep claims reminder/escalation updates and emits socket events.

**Gaps:** no attachment/evidence pathway or durable notifications; live service/realtime/integration coverage was not run; multi-instance scheduler deployment needs a coordination design.

### Event and announcement publication

1. Admin event page calls `/events`; event coordinator submits a draft; backend validates references/dates and updates state.
2. Principal/admin approval changes pending event to published and emits to creator/coordinator and selected audience.
3. Announcement management writes draft, then publish endpoint transitions draft and sends socket notice.
4. Dashboard announcement feed reloads active published announcements filtered by audience role, department, publish time and expiry.

**Gaps:** event participant registration/capacity is not implemented; notification delivery is transient; read-state and background lifecycle transitions are absent.

### SQA finding and corrective action

1. SQA UI retrieves audits/findings and eligible assignees from `/api/sqa`.
2. Controllers persist audit and embedded finding data in `QualityAudit`, checking department/assignee and role scope.
3. Assigned teacher/staff can update a limited subset of finding fields; SQA manager can edit broader fields.
4. Report endpoint aggregates audit/finding status and the UI can export CSV.

**Gaps:** no dedicated SQA tests; settings/reminders and evidence/sign-off/verification workflows are absent; authorization policy is split across route permission and controller role checks.

## Prioritized production roadmap

### P0 — Security and operational correctness

1. **Make System Settings real or remove misleading controls:** enforce registration flags, verification policy, maintenance mode, session timeout, notification preferences, and configured lockout policy in their owning services; add tests for each setting.
2. **Complete authorization review:** build a route × role × ownership/sensitivity matrix and test every detail/list/mutation path, especially event visibility, SQA worker updates, announcement ownership/delete/publish, department-scoped records, and custom DB roles.
3. **Harden sessions and browser token storage:** evaluate secure HttpOnly cookie sessions or equivalent XSS controls, short/rotatable sessions, password/MFA policy, and socket invalidation on logout/suspension/role change.
4. **Make audit and sensitive-data controls production-grade:** define retention, redaction, access monitoring, and tamper-resistant archival for audit logs and confidential complaints; ensure system-generated state changes are attributable.
5. **Establish safe repeatable integration testing:** make every integration test require a clearly named isolated DB, fail closed without it, reset only its isolated database, and verify no test uses `MONGODB_URI`.

### P1 — Finish existing modules

6. Add persistent notification records/inbox with read state, retries, delivery status, preferences, and a shared adapter/queue for multiple backend instances.
7. Complete event registration, capacity enforcement, attendee exports/check-in, conflict checks, lifecycle scheduling, and notifications.
8. Add SQA test coverage and complete CAPA evidence, ownership, due reminders, review/verification, and signed/archived reports.
9. Add complaint attachment/evidence handling with private storage, malware scanning, access checks, retention, and audit trails; design SLA scheduling for horizontal scale.
10. Add complete browser/API end-to-end coverage and accessibility checks for login, provisioning, role management, complaints, events, announcements, and SQA.

### P2 — Build out the College Management System

11. Define institution-specific academic hierarchy (campus, school, program, term, course, section) and ownership/access model.
12. Implement student records, admissions, enrollment, timetable, attendance, exams/grades/transcripts, and faculty teaching workflows with audit and approval rules.
13. Implement fees/invoices/payments/refunds and financial reconciliation with appropriate payment-provider and accounting controls.
14. Add library, hostel, transport, advising, guardian, and resource scheduling modules based on institutional scope.
15. Add import/export and migration tools, reporting/data warehouse needs, and retention rules across academic and administrative records.

### P3 — Deployment and operations

16. Add CI for lint, build, unit tests, isolated integration tests, dependency/security scanning, and migration checks.
17. Add reproducible deployment configuration (container/runtime, reverse proxy/TLS, frontend hosting, MongoDB backup/restore, environment-variable schema, health/readiness checks).
18. Add structured logs, metrics, traces, error reporting, SLA/socket queue monitoring, backup restore drills, and capacity/load testing.

## Test evidence and limitations

- Backend full default suite: **51 passed, 0 failed, 7 skipped**. The skipped tests require opt-in database integration flags; no live database was used. Added a regression check for Event Coordinator deletion scope.
- Frontend event-time unit tests: **3 passed, 0 failed**. Frontend production build: **passed**. Frontend lint: **passed with existing warnings** for React effect state updates, unused variables, memoization, and hook dependencies.
- Not run: MongoDB integration tests, live SMTP, live Socket.IO/browser flows, deployment tests, and performance/security testing.
- No `.env` values were included or inspected for this report.
- The workspace root did not expose a Git repository (`git status` returned “not a git repository”), so repository cleanliness/history could not be assessed.

### Changes applied during revalidation

- Restricted assignment and management of `principal` staff accounts to the canonical Super Admin.
- Restricted Event Coordinator deletion to their own draft, rejected, or pending events; published/active records cannot be deleted by them.
- Fixed SQA worker filtering when Mongoose returns a populated assignee object.
- Routed the existing `/verify-email` page so registration links have a frontend destination.
- Removed an invalid update-pipeline option from invitation acceptance and enabled update validators.
- Marked the locally provisioned initial Admin email as verified so the generated account can sign in.
- Routed frontend logout actions through the backend session invalidation endpoint before local state is cleared.
