# Database Integration Audit

## Existing persistence

MongoDB is connected through Mongoose. Existing collections/models: `User`, `Role`, `Department`, `SystemSetting`, `AuditLog`, `Event`, `Announcement`, `Complaint`, `ComplaintCategory`, `ComplaintSlaPolicy`, `QualityAudit`, `AcademicYear`, `Semester`, `Course`, `Subject`, `Enrollment`, `StudentProfile`, `FacultyProfile`, `TimetableEntry`, `AttendanceSession`.

Academic records have timestamps, field validation, references, and unique/lookup indexes. Examples include unique year names and current-year partial uniqueness; semester number per year; course codes; subject code per course/semester; enrollment uniqueness per student/semester; and unique profile ownership/identifier. API controllers use Mongoose, not localStorage, and return database errors as API errors.

## Verified by source inspection

- Academic catalog route is mounted at `/api/academics` and requires authentication plus permissions.
- Generic academic CRUD uses allowlisted fields, bounded pagination, allowlisted sort keys, escaped search, populated references and soft deactivation.
- Academic create/update validates referenced departments, years, semesters, courses, users and enrollment relationships.
- Students have a self-service endpoint limited to the authenticated account's StudentProfile.
- Teachers have a teaching endpoint querying subjects assigned to their user ID.
- Department Heads receive department scoping for courses, profiles, subjects and enrollments.
- Existing integration test helper requires explicit test database configuration; no live DB was connected in this audit.

## Gaps / risks to verify

- No durable `Notification`, `Exam`, `Assessment`, `Result`, `Assignment`, `Document`, or finance model exists.
- Generic `academics:read` is institution-wide except Department Head scoping; currently only roles configured with that permission can call it. Review future role grants before adding faculty/student access.
- The academic controller performs multiple reference checks before writes, but there is no multi-document transaction. Current workflows issue one primary record write, so no multi-write transaction was required by the inspected path.
- Verify database indexes are built in the target database; code declarations do not prove deployed index state.
- Verify test environment variables point only at a disposable database before running opt-in integration tests.

## Flow status

| Flow | Status |
|---|---|
| Academic catalog UI → `academicService` → authenticated route → permission middleware → controller → Mongoose | Connected in code; live DB unverified |
| Student profile/enrollments/subjects → `/academics/me` → authenticated student self permission | Connected in code; dashboard integration completed in this work; live DB unverified |
| Faculty assigned subjects/students → `/academics/teaching/me` → authenticated teaching permission | Connected in code; dashboard integration completed in this work; live DB unverified |
| Timetable UI → `/api/timetable` → auth + `timetable:read` / `timetable:manage` → scoped controller → Mongoose | Connected in code; MongoDB integration and deployed role seeding unverified |
| Attendance form → `/api/attendance/sessions` → auth + `attendance:mark` → subject/faculty/department/enrollment validation → atomic AttendanceSession document | Connected in code; MongoDB persistence/API verification unverified |
| Student attendance dashboard → `/api/attendance/me` → authenticated StudentProfile → own embedded marks only | Connected in code; MongoDB verification unverified |
| Faculty/Department Head/Admin/Principal dashboard summaries → `/api/attendance/overview` → role-scoped aggregation | Connected in code; MongoDB verification unverified |
| Durable notifications → MongoDB inbox → frontend | Not implemented |
| Exams/results → MongoDB | Not implemented |
