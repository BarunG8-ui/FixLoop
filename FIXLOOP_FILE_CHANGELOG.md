# FixLoop File Changelog

This workspace does not contain Git metadata. This inventory records files created or modified during the documented FixLoop implementation slices based on source and documentation inspection; it is not a Git diff. No files were removed as part of the attendance implementation (this changelog was rewritten to remove duplicate entries from earlier notes).

## Attendance milestone — created

- `backend/src/models/AttendanceSession.js` — session schema, embedded student marks, validation, timestamps and duplicate/query indexes.
- `backend/src/controllers/attendance.controller.js` — role-scoped subject, roster, session, student history and aggregate operations; reference/ownership validation and attendance calculations.
- `backend/src/routes/attendance.routes.js` — authenticated attendance API and permission gates.
- `backend/tests/attendanceModel.test.js` — model, duplicate-index, roster, input validation, percentage and permission tests.
- `frontend/src/services/attendanceService.js` — API service functions.
- `frontend/src/pages/Attendance.jsx` — student, faculty, Department Head and institutional attendance workspace.
- `frontend/src/pages/Attendance.css` — responsive attendance styling.

## Attendance milestone — modified

- `backend/src/app.js` — mount `/api/attendance`.
- `backend/src/config/permissions.js` — add attendance read, mark and analytics permissions to applicable role presets.
- `frontend/src/App.jsx` — protected attendance route.
- `frontend/src/pages/Dashboard.jsx` and `frontend/src/pages/Dashboard.css` — database-backed student/faculty/Department Head attendance summaries and navigation.
- `frontend/src/services/adminDashboardService.js` — expose attendance overview service.
- `frontend/src/pages/admin/AdminDashboard.jsx` and `frontend/src/pages/admin/AdminDashboard.css` — authorized institutional aggregate panel and attendance action.
- `docs/API_ENDPOINT_REFERENCE.md` — document attendance routes, permissions and constraints.
- `docs/DATABASE_SCHEMA_REFERENCE.md` — document AttendanceSession references and indexes.
- `docs/COMPLETE_PROJECT_AUDIT.md` — update route inventory and attendance classification.
- `docs/MILESTONE_IMPLEMENTATION_PLAN.md` — update dependencies and next steps after attendance implementation.
- `FIXLOOP_IMPLEMENTATION_TRACKER.md` — record implementation and verification blocker.
- `docs/TESTING_REPORT.md` — record actual test results and unavailable integrations.
- `docs/FINAL_IMPLEMENTATION_REPORT.md` — record attendance changes, validation results and limits.
- `FIXLOOP_FILE_CHANGELOG.md` — maintain the implementation inventory.

## Earlier implementation slice — created

- `backend/src/models/TimetableEntry.js`
- `backend/src/controllers/timetable.controller.js`
- `backend/src/routes/timetable.routes.js`
- `backend/tests/timetableModel.test.js`
- `frontend/src/services/timetableService.js`
- `frontend/src/pages/Timetable.jsx`
- `frontend/src/pages/Timetable.css`
- `docs/COMPLETE_PROJECT_AUDIT.md`
- `docs/MILESTONE_IMPLEMENTATION_PLAN.md`
- `docs/DATABASE_INTEGRATION_AUDIT.md`
- `docs/ROLE_PERMISSION_MATRIX.md`
- `docs/API_ENDPOINT_REFERENCE.md`
- `docs/DATABASE_SCHEMA_REFERENCE.md`
- `docs/TESTING_REPORT.md`
- `docs/FINAL_IMPLEMENTATION_REPORT.md`

## Earlier implementation slice — modified

- `frontend/src/pages/Dashboard.jsx` and `frontend/src/pages/Dashboard.css` — student and faculty academic self-service data and states.
- `frontend/src/App.jsx` — protected timetable route.
- `backend/src/config/permissions.js` — timetable permissions.
- `backend/src/app.js` — timetable API registration.
- `docs/COMPLETE_PROJECT_AUDIT.md`, `docs/MILESTONE_IMPLEMENTATION_PLAN.md`, `docs/DATABASE_INTEGRATION_AUDIT.md`, `docs/ROLE_PERMISSION_MATRIX.md`, `docs/API_ENDPOINT_REFERENCE.md`, `docs/DATABASE_SCHEMA_REFERENCE.md`, `docs/TESTING_REPORT.md`, `docs/FINAL_IMPLEMENTATION_REPORT.md` — audit and implementation status.
- `FIXLOOP_IMPLEMENTATION_TRACKER.md` — milestone tracker.

## Removed

- None.
