# FixLoop Authentication Implementation

## Implemented

- Added `/register` student UI with confirmation, contact details, student ID, department/course options, and admission year.
- Extended `POST /api/auth/register` with strict student-only role assignment, field validation, active department/course validation, duplicate email and student-ID checks, registration settings, and hashed verification tokens.
- Added public registration options and verification resend endpoints. Verification tokens are replaced on resend, hashed at rest, expire after 30 minutes, and are consumed once.
- Added configurable email verification and student approval. Verified students requiring approval remain pending until a Super Admin approves them. Admin UI distinguishes student verification, approval, and institutional invitations.
- Added configurable minimum password length (8–64), letter and number requirements, matching confirmation for registration/invitation/reset/change flows, and byte-length limits for bcrypt.
- Added per-user failed-login counters and 15-minute lockout after the configured maximum, plus successful-login reset and audit events.
- Added authenticated password changes and account-specific Admin password-reset links. Reset links are one-use, expire after 30 minutes, and only their SHA-256 digest is stored. Password reset completion revokes sessions.
- Added a Change Password page, links from shared and Admin navigation, and Super Admin reset action in User Management.
- Expanded account search/activity and Super Admin dashboard statistics with real MongoDB counts, recent registrations, recent logins, and password activity.
- Added supporting User indexes for role/status, verification status, and recent login queries.

## Affected files

- Backend: `src/controllers/auth.controller.js`, `src/controllers/adminUser.controller.js`, `src/controllers/adminDashboard.controller.js`, `src/controllers/settings.controller.js`, `src/models/User.js`, `src/models/SystemSetting.js`, `src/routes/auth.routes.js`, `src/routes/adminUser.routes.js`.
- Frontend: `src/App.jsx`, `src/pages/StudentRegistration.jsx`, `src/pages/ChangePassword.jsx`, `src/pages/Login.jsx`, `src/pages/AccountSetup.jsx`, `src/pages/Dashboard.jsx`, `src/pages/admin/UserManagement.jsx`, `src/pages/admin/AdminDashboard.jsx`, `src/pages/admin/SystemSettings.jsx`, related CSS, and `src/components/admin/AdminSidebar.jsx`.
- Tests: `backend/tests/authVerification.integration.test.js`, `backend/tests/provisioningApi.integration.test.js`.

## Security decisions

- No password retrieval or plaintext temporary credential is exposed. Admin password reset always emails a one-time link.
- Public registration cannot pass role data into persistence; role is hard-coded to `student`.
- Admin approval is limited to email-verified student records. Pending invitations still require acceptance by the invitee.
- Password changes, reset completion, role changes, and account status changes invalidate earlier JWTs through `tokenVersion`.
- Existing application architecture and data are retained. No production database was connected, migrated, or reset.

## Verification state

See `FIXLOOP_AUTHENTICATION_TEST_REPORT.md` for the commands and results. MongoDB-backed integration behavior is not verified in this environment because `MONGODB_TEST_URI` is absent.
