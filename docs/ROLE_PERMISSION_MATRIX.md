# Role and Permission Matrix

Canonical identifiers are taken from `User.USER_ROLES` and `config/permissions.js`; labels below are display labels only.

| Existing role ID | Display label | Dashboard/workspace | Key configured permissions / data boundary |
|---|---|---|---|
| `admin` | Administrator / Super Admin | Admin dashboard | `*` only when canonical active system Admin record is present; backend checks canonical role. |
| `principal` | Principal / Institutional Head | General institutional dashboard | Institutional academic, timetable and aggregate attendance read; users/departments/staff, events, announcements, complaints oversight and analytics permissions. Not an unrestricted wildcard. |
| `sqa_officer` | SQA Officer | SQA workspace | SQA read/audit/report, complaint analytics, departments and announcements. |
| `department_head` | Department Head | Department services | Academic, timetable and attendance read/analytics; session and reporting data are scoped to headed departments. Attendance marking remains with assigned Faculty. |
| `teacher` | Faculty / Teacher | Faculty dashboard | `academics:teach`, timetable/attendance read, attendance mark and scoped analytics, events read/create, announcements read, complaint read/create. Attendance is limited to currently assigned subjects and enrolled rosters. |
| `student` | Student | Student dashboard | `academics:self`, timetable/attendance read, events and announcements read, complaint read/create. Attendance is limited to the authenticated student's records. |
| `staff` | Staff | Staff dashboard | Academic read, SQA, events/announcements and complaint read/create. |
| `event_coordinator` | Event Coordinator | Event services | Event read/create/update/delete and announcement read/create/update. |
| `anti_ragging_council` | Anti-Ragging Committee / Officer | Confidential complaint services | Sensitive oversight and anti-ragging complaint permissions; must use complaint authorization scope. |

## Guardrails

- Never grant a wildcard to any role other than the canonical Admin record.
- Backend permissions are authoritative; frontend route and button checks are presentation controls only.
- Active role records are required by permission middleware. Missing role records do not grant permissions.
- Do not infer unrestricted institutional data access from the Principal label.
- Student self-service and faculty teaching endpoints derive ownership/assignment from the authenticated user, not request body identifiers.
- Students do not receive `attendance:mark`; handlers reject student-role writes even if another role permission is also present.
- Principal receives aggregate attendance permission, not roster or attendance-mark permission. Institution-wide endpoint responses omit low-attendance student identities.
- Anti-ragging data must use complaint authorization and must not be broadcast to general role/department rooms.
