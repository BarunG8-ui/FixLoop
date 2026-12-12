# Testing Report

Executed 2026-12-12 in the FixLoop workspace after attendance implementation.

| Command/check | Result |
|---|---|
| `cd backend && npm test` | 77 tests: 68 passed, 1 failed, 8 skipped. The only failure is `tests/authRateLimit.test.js`: the environment rejects binding `127.0.0.1` with `listen EPERM`. Eight opt-in integration tests were skipped. |
| `cd backend && node --test tests/attendanceModel.test.js tests/timetableModel.test.js tests/academicModel.test.js tests/authorizationSecurity.test.js` | 27 passed, 0 failed, 0 skipped. Covers attendance model/validation/index declarations, percentage rules, permission presets, existing RBAC and academic/timetable unit checks. |
| `cd backend && node --check` for attendance controller/routes/model and `src/app.js` | Passed. |
| `cd frontend && npm test` | 8 passed, 0 failed. |
| `cd frontend && npm run build` | Passed; Vite production build completed and includes the attendance page/service. |
| `cd frontend && npm run lint` | Exit 0. Existing lint warnings remain; the new Attendance page has two `react(set-state-in-effect)` warnings. |
| `MONGODB_TEST_URI` availability | Not configured. |

## Attendance verification boundary

Attendance unit checks verify schema-level validation, duplicate index declarations, exact enrolled-roster validation, caller-supplied ownership rejection, date parsing, percentage behavior, and source role grants. They do not exercise MongoDB or the HTTP route/controller against persisted data.

The following requested checks could not run because no isolated MongoDB test URI is configured: create/update persistence, duplicate-write behavior against deployed indexes, student ownership through the API, faculty assignment denial, department isolation, data reload persistence, and MongoDB-backed percentage aggregation. No development or production database was used or modified. Browser tests at 1440, 1280, 768, 430 and 375 pixels were also not run.

To complete database verification, provide `MONGODB_TEST_URI` pointing to a disposable database whose name includes a test segment, then add/run attendance API integration coverage alongside the existing opt-in suites. Do not point it to the configured development or production database. Re-run the full backend suite in an environment that allows loopback binding to clear the `authRateLimit` test limitation.
