# Phase 1B: Institutional account provisioning

## Configuration

Set these backend environment variables:

```dotenv
CLIENT_URL=https://fixloop.example.edu
SMTP_HOST=smtp.example.edu
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=fixloop@example.edu
SMTP_PASS=<secret from deployment secret storage>
SMTP_FROM=FixLoop Institutional Services <fixloop@example.edu>
```

`CLIENT_URL` must be the public frontend origin and must use HTTPS in production. Keep SMTP credentials in the deployment secret manager, never in source control. Nodemailer 10 requires Node.js 20 or newer. Install the new backend dependency with `npm install` from `backend/` when network access is available; this workspace could not reach the npm registry, so Nodemailer could not be downloaded here.

## Role seed

After deploying the code, run `node src/seeds/role.seed.js` from `backend/` to add the `sqa_officer` system role and refresh role labels and permissions. The canonical Super Admin role remains the existing database role named `admin` with its protected wildcard grant.

## API

All `/api/admin/users` endpoints require an authenticated account with the active canonical `admin` role and the listed permission.

| Method and path | Permission | Purpose |
|---|---|---|
| `GET /api/admin/users` | `users:read` | Search, filter, paginate and retrieve database-wide status and role counts. Query: `search`, `role`, `status`, `department`, `page`, `limit`. |
| `GET /api/admin/users/:userId` | `users:read` | Read account details. |
| `GET /api/admin/users/:userId/activity` | `users:read` | Read paginated account audit history. |
| `POST /api/admin/users/invitations` | `users:create` | Create a pending account and send a 72-hour invitation. |
| `POST /api/admin/users/:userId/resend-invitation` | `users:update` | Replace and resend a pending invitation. |
| `PATCH /api/admin/users/:userId` | `users:update` | Update name, institutional ID, phone or department. |
| `PATCH /api/admin/users/:userId/roles` | `users:manage_roles` | Assign active database roles and revoke current JWT sessions. |
| `PATCH /api/admin/users/:userId/status` | `users:update` | Suspend, disable or reactivate an account and revoke current JWT sessions. Pending accounts cannot be activated through this endpoint. |
| `POST /api/auth/accept-invitation` | Public, rate limited | Body `{ "token": "…", "password": "at least 12 characters" }`; activates a valid invitation once. |
| `POST /api/auth/password-reset/request` | Public, rate limited | Body `{ "email": "…" }`; always returns a generic response. |
| `POST /api/auth/password-reset` | Public, rate limited | Body `{ "token": "…", "password": "at least 12 characters" }`; consumes a 30-minute reset token and revokes JWT sessions. |

Invitation and password reset tokens are random, single-use values. MongoDB stores only SHA-256 hashes. The activation and reset links are delivered only by email; API responses and logs do not contain raw tokens or SMTP credentials.

## Manual verification

1. Seed roles and verify `admin` is canonical and active and `sqa_officer` has only its explicit SQA permissions.
2. Configure SMTP and `CLIENT_URL`, then sign in as an active canonical Super Admin.
3. Create an invitation in User Administration; verify it appears as pending and the message reaches the recipient.
4. Open the invitation link, set a 12-character-or-longer password, and verify the account becomes active and can sign in.
5. Retry the link, try an expired link, and verify both are rejected.
6. Sign in as a student or an account with a noncanonical `admin` role string and verify invitation creation is denied by the API.
7. Suspend and reactivate an account; verify the suspended session is rejected and old JWTs stay revoked after reactivation.
8. Review the account activity in User Administration and confirm provisioning, activation, role, status and password reset actions are recorded.

## Limitations and deployment notes

- Expiry notification is sent when a recipient attempts an expired invitation link; this code does not run a scheduled expiry-notification job.
- Password reset links last 30 minutes. Invitation links last 72 hours.
- This workspace had no network access to the npm registry. Nodemailer is declared in the backend manifests but has not been downloaded or exercised here; run `npm install` in `backend/` in a network-enabled environment to refresh package-lock metadata before deployment.
- There is no dedicated SQA audit/defect/compliance module in the current app. This phase adds a separate least-privilege SQA role and permissions for those future operations.
- MongoDB/API integration tests require `MONGODB_URI`, seeded canonical roles and `PROVISIONING_INTEGRATION=1` (or `RBAC_INTEGRATION=1` for the existing RBAC suite).
