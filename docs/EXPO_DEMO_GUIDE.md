# FixLoop Expo Demo Guide

## Project overview

FixLoop is a college services and administration platform. It combines authenticated role-based portals with user and staff provisioning, department management, campus announcements and events, grievance workflows, analytics, audit activity, and a Software Quality Assurance workspace.

## Technology and architecture

- Frontend: React 19, Vite, React Router, CSS, Lucide React, Axios, Socket.IO client.
- Backend: Node.js, Express 5 (CommonJS), Mongoose, MongoDB, JWT, database-backed role permissions, Socket.IO.
- The Vite frontend calls the Express API at `http://localhost:5001/api` by default. Set `VITE_API_URL` to change this.
- Express connects to the MongoDB URI in `backend/.env`; the server requires both `MONGODB_URI` and `JWT_SECRET`. Keep those values private.
- Socket.IO supports live complaint, event, and announcement updates. Backend health is exposed at `http://localhost:5001/api/health`.

## Portals and sign-in destinations

Every role uses the same authenticated login page. There are no role-specific login pages and no authentication bypass URLs.

| Portal | Login URL | Landing URL |
| --- | --- | --- |
| Super Admin | `http://localhost:5173/login` | `http://localhost:5173/admin/dashboard` |
| Principal | `http://localhost:5173/login` | `http://localhost:5173/dashboard` |
| Department Head | `http://localhost:5173/login` | `http://localhost:5173/dashboard` |
| Faculty / Teacher | `http://localhost:5173/login` | `http://localhost:5173/dashboard` |
| Student | `http://localhost:5173/login` | `http://localhost:5173/dashboard` |
| Staff | `http://localhost:5173/login` | `http://localhost:5173/dashboard` |
| Event Coordinator | `http://localhost:5173/login` | `http://localhost:5173/dashboard` |
| Anti-Ragging Council | `http://localhost:5173/login` | `http://localhost:5173/dashboard` |
| SQA Officer | `http://localhost:5173/login` | `http://localhost:5173/sqa/dashboard` |

The port shown assumes Vite can bind its default port 5173. If Vite reports that the port is occupied, use the URL printed in its startup output. The backend defaults to port 5001.

## Actual frontend route directory

- `/login` — shared login.
- `/dashboard` — role-aware landing page for all non-admin, non-SQA roles.
- `/admin/dashboard` — Super Admin dashboard; it also preserves a Principal view if a Principal visits this legacy route directly and passes its permission check.
- `/admin/users`, `/admin/roles`, `/admin/roles-permissions`, `/admin/departments`, `/admin/staff`, `/admin/events`, `/admin/announcements`, `/admin/complaints`, `/admin/analytics`, `/admin/audit-logs`, `/admin/settings` — permission-protected management screens.
- `/complaints` and `/grievance/track` — authenticated complaint tracking and complaint access.
- `/grievance` — public grievance information page; submitting requires an authenticated session through the complaint portal.
- `/sqa/dashboard`, `/sqa/audits`, `/sqa/findings`, `/sqa/corrective-actions`, `/sqa/reports` — SQA workspace, with additional permission checks for editing and reports.
- `/accept-invitation`, `/reset-password`, `/email-change/verify` — account setup and verification flows.
- `/` redirects to the authenticated dashboard or login. Unknown paths redirect to the appropriate landing page.

## Core features present in the codebase

- JWT login, account status validation, password reset request, invitation acceptance, profile update, and email verification flows.
- Database-backed permissions; inactive roles are not granted access. The backend enforces permissions even when a frontend route is visited directly.
- User invitations and role management.
- Student/user records, faculty and staff directory, department workflows.
- Announcement drafting, publishing, and active announcement feed.
- Event creation, submission, approval, rejection, and status updates.
- Complaint submission, listing/detail, assignment, resolution, reopening, clarification, remarks, and category/configuration controls. The server scopes complaint visibility and restricts confidential/anti-ragging workflows.
- Principal aggregate statistics and Super Admin statistics where the relevant endpoint is available.
- Analytics, audit logs, system settings, Socket.IO updates, and SQA audits/findings/corrective actions/reports.

## Demo accounts

No ready-to-use demo account credentials are configured or documented in the repository. Do not use a production account or modify production data for the expo. The project includes a guarded interactive Super Admin provisioning script (`backend/scripts/createAdmin.js`), which refuses to create a duplicate Admin and requires `FIXLOOP_ADMIN_PASSWORD`; it is not a nine-role demo seeder. Existing role seed scripts update role permissions and should only be run against an explicitly chosen local database after checking its URI.

For a demo, use accounts already provisioned in a local/demo database by the project owner. To provision accounts safely, first configure `backend/.env` to point to a disposable local development database, seed roles if necessary, then invite users from the authenticated user management screen and complete the invitation flow. Never place credentials in frontend source or commit them to documentation.

## Starting the application

Prerequisites: Node.js supported by the installed Vite release, npm dependencies, and a MongoDB instance reachable via the backend configuration.

Terminal 1, backend:

```sh
cd backend
npm install
npm run dev
```

Terminal 2, frontend:

```sh
cd frontend
npm install
npm run dev
```

Open the Vite URL printed in Terminal 2, usually `http://localhost:5173`. The production frontend bundle can be generated with `cd frontend && npm run build`.

## Verify MongoDB and API

1. Confirm `backend/.env` has the intended local `MONGODB_URI`, `JWT_SECRET`, and optional `PORT=5001`. Do not display or share secret values.
2. Start the backend and check `http://localhost:5001/api/health`. A healthy response reports `"database":"Connected"` and HTTP 200. HTTP 503 means MongoDB is not connected.
3. Confirm the backend startup output reports port 5001 and that the frontend login page loads.
4. Sign in with a pre-provisioned account and check announcements, events, or another role-authorized endpoint in the UI.

## Expo demonstration sequence

This sequence depends on having one local demo account for each named role and suitable sample records. The UI must not be presented as proof of a workflow unless its account can complete the operation in the demo database.

1. Login as Super Admin and show the institutional dashboard.
2. Open users and departments; demonstrate an invite or department update only if local demo data supports it.
3. Open faculty/staff management and show the directory or an authorized edit.
4. Publish an announcement and verify it appears in the active feed.
5. Create an event; submit it for approval if approval is part of the chosen account workflow.
6. Login as Student and show the student dashboard and campus announcements/events.
7. Submit a complaint and open its tracking view to show its status/reference.
8. Login as Department Head and demonstrate department-scoped complaint assignment/resolution if the seeded user has a department and an eligible complaint.
9. Login as Principal and show its institution overview and available aggregate statistics.
10. Login as SQA Officer and show the quality audit, findings, corrective action, and report workflow.

## Troubleshooting

- Backend exits during startup: check that the intended MongoDB is reachable and `MONGODB_URI` and `JWT_SECRET` are set. Startup also prepares complaint categories and SLA configuration.
- `/api/health` returns 503: MongoDB connection is down or points at the wrong host; check backend startup output and the local URI without sharing credentials.
- Login succeeds but a page is denied: confirm the account is active, its role is active in the database, and that role has the required permission. Backend authorization is authoritative.
- Login returns an invalid account response or session fails: use a provisioned active account and complete any required invitation/email verification steps.
- Vite uses another port: use the exact local URL printed by Vite and ensure backend `CLIENT_URL` allows that origin if changed.
- API requests fail from the browser: confirm backend port 5001, inspect the health endpoint, and set frontend `VITE_API_URL` only if the backend is hosted at another URL.
- Integration tests requiring MongoDB: use only a dedicated `MONGODB_TEST_URI` whose database path contains a distinct `test` segment. Do not point tests at `MONGODB_URI`.

## Verified limits to keep in mind

- Demo credentials are not supplied by this repository; local demo accounts must be provisioned before the live walkthrough.
- Department Head staff and department reads are restricted to departments they head; complaint assignment is department constrained by the server. Other departmental views should be demonstrated only where the user’s backend permissions and records support them.
- Individual profile editing and academic records such as attendance, grades, or course enrollment are not currently represented as complete workflows in this project.
- If email delivery is not configured, invitation, verification, and password-reset messages may not reach a local inbox; check the email service configuration before relying on those flows in a live demo.
