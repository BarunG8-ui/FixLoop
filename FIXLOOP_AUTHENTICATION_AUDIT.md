# FixLoop Authentication Audit

Audit date: 2026-12-11

## Scope reviewed

Inspected the User and Role schemas, auth/admin routes and controllers, JWT and permission middleware, settings, email service, audit log model/middleware, AuthContext, protected routes, login/account setup, dashboards, User Management UI, and existing authentication/RBAC tests.

## Existing protections found

- One Express authentication API serves all stored roles. User role claims come from MongoDB, not a role field posted by the client.
- Passwords are bcrypt-hashed in the User save hook; the password field is excluded from normal queries and removed from JSON.
- Student email verification and invitation/password-reset links use random tokens stored as SHA-256 digests with expiry and one-use consumption.
- JWT validation checks signature, expiry, issuer, audience, and HS256; middleware also checks the user’s active status and `tokenVersion` against MongoDB.
- Logout, password reset, role changes, and account status changes increment `tokenVersion` to revoke existing access tokens.
- Privileged user-management routes require an active canonical Admin role and explicit permission checks. Role and status management include last-active-admin protections.
- The current role catalog has a canonical `admin` role labeled “Super Admin”; there is no separate ordinary Admin versus Super Admin role. User management is restricted to that canonical role.
- The existing client uses a shared AuthContext, server-fetched permissions, and protected routes. Login redirects Admin and SQA roles to their existing workspaces; other roles use the permission-aware dashboard.

## Gaps found and addressed in this change

- Public registration had no frontend, collected only name/email/password, and did not capture student identifiers or academic selection. Added student registration UI and server validation for phone, institutional ID, department, course, and admission year; public registration always assigns only `student`.
- Student-ID uniqueness was not checked at registration. Registration now checks it and the existing unique sparse index remains the database race-condition guard.
- Student approval existed as a status but could not be completed from the admin interface. Added the `requireStudentApproval` setting, approval of verified pending students, and separate invitation/verification actions in User Management.
- Registration email verification could not be resent. Added public and Super Admin resend endpoints, replacing the prior token hash on each resend.
- Users had no authenticated password-change workflow. Added current-password verification, confirmation, password update, audit record, and token-version revocation.
- Super Admin could not initiate account password resets from User Management. Added email-only one-use reset links; no password is disclosed. Reset completion clears `mustChangePassword` and invalidates sessions.
- Password policy was fixed at eight characters and login attempts did not lock accounts. Added configurable minimum length (8–64), letter/number checks, a configurable failed-attempt threshold, a 15-minute lock, and login failure records for known accounts.
- Account activity omitted login records, search omitted phone, and dashboard account statistics were limited. Search, per-user activity, and real database dashboard counts/recent registrations/logins now include those data.

## Remaining gaps

- MongoDB-backed authentication and UI integration could not be exercised because `MONGODB_TEST_URI` is not configured. Those tests remain opt-in and were skipped by the normal suite.
- The platform uses bearer JWTs in browser localStorage and has no refresh-token rotation or refresh-token reuse detection. The existing `tokenVersion` mechanism supports revocation, but XSS exposure remains a client-storage risk.
- Default access-token lifetime is one day (`JWT_EXPIRES_IN` can override it); a short-lived access token plus refresh-session design is not implemented.
- Staff, faculty, and other institutional users are provisioned by invitation. There are no separate first-party role-specific login systems, which is intentional; they share `/api/auth/login`.
- HOD maps to the existing `department_head` role. Dedicated independent dashboard modules do not exist for every role; most users share the permission-filtered dashboard.
- Public registration stores academic selection on User as requested course/admission metadata. It does not atomically create the related StudentProfile/Enrollment records.
- Account deletion with comprehensive relationship checks is not implemented. Existing account suspension/disable operations are the available controlled access-removal path.
- A distinct ordinary Admin/Super Admin role boundary would require an explicit role model and data migration; the current canonical `admin` is the Super Admin boundary.
- Password reuse protection checks only the current password; no password history is stored. Lock duration is fixed at 15 minutes.
- Audit entries are application-level records protected by route authorization, not tamper-evident or immutable storage. Failed attempts for unknown email addresses are not attributable to a user record.
- `CLIENT_URL` and SMTP credentials must be set for production email delivery. Production link delivery was not tested.

## Overall assessment

The core existing authentication/RBAC foundation is sound and the identified practical gaps listed above were addressed. This change does not satisfy every item in the supplied production-readiness acceptance list; the remaining gaps above need follow-up implementation and isolated database/runtime verification before claiming complete production readiness.
