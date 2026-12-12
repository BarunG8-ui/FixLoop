# Database Schema Reference

Mongoose models in `backend/src/models`; all listed models use timestamps unless noted by source. No production or user database was connected for this report.

| Collection/model | Key references and purpose | Important constraints |
|---|---|---|
| User | Optional Department/Course references; identity, account status, roles, password/session metadata | Unique email and institutional ID; password excluded by default; bcrypt hook; role allowlist; account status enum |
| Role | Role identity and permission list | Unique immutable name; Admin wildcard accepted only for canonical system Admin |
| Department | Head → User; creator → User | Unique name/code; active/inactive status |
| AcademicYear | Creator → User | Unique name; date range; partial unique current year; status enum |
| Semester | AcademicYear | Unique semester number per year; date range; status enum |
| Course | Department and creator → User | Unique code; level/status enums; department lookup index |
| Subject | Course, Semester, Faculty → User | Unique code per course/semester; faculty/semester lookup index |
| StudentProfile | User and Department | Unique user and student number; status enum |
| FacultyProfile | User and Department | Unique user and employee number; status enum |
| Enrollment | StudentProfile, Course, AcademicYear, Semester, creator → User | Unique student/semester; status enum; course/year/semester query index |
| TimetableEntry | Subject, Course, Semester, creator → User | Day/time validation; course/semester/day, subject/day and room/day indexes; deactivated rather than deleted |
| AttendanceSession | Faculty → User; Department, Subject, Course, AcademicYear, Semester; optional TimetableEntry; embedded attendance marks → StudentProfile; createdBy/updatedBy → User | Timestamps; mark status enum and bounded remarks; unique student mark validation; unique partial indexes prevent duplicate class-session/date and unscheduled subject/course/semester/date entries; department/faculty/date and embedded student/date lookup indexes |
| Event | Creator/organizer and event workflow data | Workflow/status/date indexes (see model) |
| Announcement | Creator, role/department audience | Audience and publication fields (see model) |
| Complaint | Submitter, assignee, department and confidential complaint data | Status/category/SLA and authorization-related fields (see model) |
| ComplaintCategory | Complaint taxonomy/configuration | Unique slug/config constraints (see model) |
| ComplaintSlaPolicy | Complaint SLA configuration | Policy constraints and timestamps |
| QualityAudit | Quality audit records and findings | Audit status, department and evidence metadata (see model) |
| AuditLog | Actor and recorded action/resource metadata | Append-oriented audit records and query indexes |
| SystemSetting | System configuration | Key-based setting persistence |

## Missing collections for requested scope

No models currently exist for examination, internal assessment, results/transcripts, assignments, durable notifications, document metadata/storage, payment or finance records. Attendance has a model, scoped APIs and UI, but its MongoDB persistence remains unverified until tested against the isolated test database.

## Data-integrity notes

The catalog validates references before writes, uses unique indexes for duplicate prevention, and deactivates instead of deleting academic records. Attendance writes the session and its student marks together in one MongoDB document; ownership and course roster are checked from database relationships. No current inspected workflow requires a multi-document transaction. Verify index creation and persistence against the isolated test database before deployment.
