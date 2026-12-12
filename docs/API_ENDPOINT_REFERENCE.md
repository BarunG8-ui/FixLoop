# API Endpoint Reference

All endpoints are mounted under `/api`. Except public account actions and health checks, routes require a valid authenticated session and the documented permission. Source of truth: `backend/src/app.js` and `backend/src/routes/*.routes.js`.

## Platform

| Prefix | Operations | Access |
|---|---|---|
| `/health` | GET database/application health | Public; returns 503 when MongoDB is disconnected |
| `/auth` | Register, login, verification, invitations, password changes/resets, current account | Public and authenticated actions vary by route |
| `/permissions` | Current user's permissions; admin role listing and permission management | Authenticated; admin role changes require canonical Admin and relevant permission |
| `/admin` | User listing, invitations, account status/roles, verification/password actions | Canonical active Admin plus operation permission |
| `/admin/dashboard` | `/stats`, `/principal-stats` | Admin or Principal respectively |
| `/departments` | List/details, create/update/deactivate, related department records | Authenticated plus department permissions |
| `/staff` | List/details/create/update/status | Authenticated plus staff permissions |
| `/events` | List/details/create/update/submit/approve/reject and deactivate | Authenticated plus event permissions and workflow checks |
| `/announcements` | Active/list/create/publish/update/delete | Authenticated; permission and audience checks |
| `/complaints` | Complaint list/details/create/assign/status/remarks/reopen/close, categories, config, assignees, analytics | Authenticated; complaint permission plus per-record confidentiality/scope checks |
| `/sqa` | Quality audit, findings, corrective action and reports operations | Authenticated plus SQA permissions |
| `/analytics` | Analytics/report queries | Authenticated plus analytics permission |
| `/audit-logs` | Query audit history | Authenticated plus audit-log permission |
| `/settings` | Read/update system settings | Authenticated plus settings permission |
| `/timetable` | Read scoped schedules; create/update/deactivate schedule entries | Authenticated; timetable permission plus department/class scope |
| `/attendance` | Read self/service summaries; view authorized subjects, rosters and sessions; create/update attendance sessions | Authenticated; attendance permission plus student/faculty/department scope |

## Academic catalog

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/academics/me` | `academics:self` | Current student's profile, enrollments and active subjects; ownership comes from session. |
| GET | `/academics/teaching/me` | `academics:teach` | Current teacher's assigned subjects, profile and enrolled students. |
| GET | `/academics/people/:role` | `academics:manage` | Eligible active student/teacher accounts for catalog forms. |
| GET | `/academics/:resource` | `academics:read` | Paginated/filterable catalog list. |
| GET | `/academics/:resource/:id` | `academics:read` | Scoped record detail. |
| POST | `/academics/:resource` | `academics:manage` | Create allowlisted record. |
| PATCH | `/academics/:resource/:id` | `academics:manage` | Update allowlisted record. |
| DELETE | `/academics/:resource/:id` | `academics:manage` | Soft-deactivate where supported; dependent records prevent deactivation. |

Academic resource names: `academic-years`, `semesters`, `courses`, `subjects`, `student-profiles`, `faculty-profiles`, `enrollments`. List queries support pagination (`page`, `limit`), search, resource-specific filters, and allowlisted sorting. Responses use `{ success, data }`; errors use `{ success: false, message }`.

## Timetable

`GET /timetable` accepts `page`, `limit`, `search`, `dayOfWeek`, `course`, and `semester`. Students are restricted to enrolled course-semester pairs; teachers to assigned subjects; Department Heads to their departments; Principal and canonical Admin can view institution-wide schedules. `POST /timetable`, `PATCH /timetable/:id`, and `DELETE /timetable/:id` require `timetable:manage`; Department Heads are constrained to their assigned departments. Delete deactivates the schedule entry. The controller rejects overlapping cohort, room, and assigned-faculty periods.

## Attendance

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/attendance/me` | `attendance:read` | Student's own summary, subject percentages, paginated history, optional `subject` and `semester` filters. Ownership derives from the authenticated account. |
| GET | `/attendance/overview` | `attendance:analytics` | Role-scoped aggregates; Admin/Principal receive summary statistics only. Faculty and Department Heads receive scoped low-attendance follow-up rows. |
| GET | `/attendance/subjects` | `attendance:read` | Active assigned subjects for faculty, headed-department subjects for Department Heads, institution subjects for Principal/Admin. |
| GET | `/attendance/roster?subject=<id>&semester=<id>` | `attendance:mark` | Active enrolled students for an authorized course/semester; faculty assignment and department scope are checked server-side. |
| GET | `/attendance/sessions` | `attendance:read` | Paginated scoped history; accepts `subject`, `semester`, `from`, `to`, `page`, `limit`. Admin/Principal use aggregate overview rather than personal-record listings. |
| POST | `/attendance/sessions` | `attendance:mark` | Creates a session from `{ subject, semester, date, classSession?, attendance: [{ student, status, remarks? }] }`. Server derives faculty, department, course and year; all active enrolled students must be represented once. |
| PATCH | `/attendance/sessions/:id` | `attendance:mark` | Updates marks only; cannot reassign session identity. Faculty can edit their own sessions for currently assigned subjects. Department Heads have scoped read/report access and do not mark sessions. |

Statuses are `present`, `absent`, `late`, and `excused`. Late counts as present in percentages; excused is excluded from the denominator. Session uniqueness is enforced by MongoDB indexes and duplicate writes return HTTP 409. Successful writes are recorded by the existing audit middleware.

## Socket events

Socket.IO authenticates using the same signed JWT/session version and places connections in user, authorized role and applicable department rooms. Complaint/event/announcement services emit scoped change notifications. The database remains the source of truth; durable notification inbox records are not implemented.
