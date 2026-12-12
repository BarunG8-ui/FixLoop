# FixLoop frontend terminology audit

This mapping records the existing frontend labels reviewed before the copy update. Internal component names, CSS classes, routes, API fields, permissions, and enum values remain as implemented.

## Student workspace

| Existing label or pattern | Standard display terminology | Scope |
| --- | --- | --- |
| Home / Dashboard | Student Dashboard | Student navigation and landing page |
| My complaints / Issues & complaints / Submit a complaint / Your complaints | Grievance Redressal / Grievance Tracking / Submit grievance | Student grievance service |
| Complaint number / Reference / Response target / Updates | Grievance Reference ID / Resolution Due Date / Grievance Action History | Grievance details and notifications |
| Events | Campus Events and Activities | Student navigation |
| Student services / University workspace | Academic and Campus Services / University Administration | Student dashboard grouping |
| (No existing service) | Student Information, Academic Services, Certificate and Document Requests, Fee and Payment Services, Library Services, Institutional Notifications, Application History, Account and Security | Standard reserved for future implementation; no unavailable service is advertised |

## Administration workspace

| Existing label or pattern | Standard display terminology | Scope |
| --- | --- | --- |
| Dashboard / Administration Overview | Institutional Dashboard | Admin navigation and overview |
| Users / User directory / User Management | User Administration | Navigation, page heading, and summaries |
| Roles & Permissions | Roles and Permissions | Navigation and headings |
| Departments / Departments Management | Academic Departments | Navigation and directory |
| Staff & Faculty / Staff Directory | Faculty and Staff Directory | Navigation and directory |
| Events / Events management | Campus Events Management | Navigation and management page |
| Complaints / Complaints Management | Grievance Management | Navigation and management page |
| Analytics / Analytics & Reports | Institutional Analytics | Navigation and reports |
| Audit Logs / Audit history | Audit Trail | Navigation and audit page |
| Settings / System Settings | System Configuration | Navigation and configuration page |
| Quick Actions | Administrative Actions | Institutional dashboard |
| System Status / Recent Activity | Platform Service Status / Recent Administrative Activity | Institutional dashboard |

## Grievance module

| Existing label or pattern | Standard display terminology | Scope |
| --- | --- | --- |
| Complaint / complaint record | Grievance | Student and administrative UI copy |
| Complaint number / Reference | Grievance Reference ID | List, detail, and confirmation copy |
| Submitted by / Student | Grievant | Grievance record details |
| Department | Concerned Department | Assignment and record details |
| Nodal officer | Designated Nodal Officer | Assignment and notices |
| Subject / Details / Description | Grievance Particulars | Grievance submission and detail headings |
| Internal Remarks | Confidential Investigation Notes | Restricted administrative notes |
| Response target / Deadline | Resolution Due Date | Student and administrative details |
| History / Updates | Grievance Action History | Student and administrative details |
| Department performance | Departmental Redressal Performance | Grievance analytics |

## Coverage notes

The existing frontend exposes administrator authentication and student grievance access alongside administration modules for users, roles, departments, staff, events, analytics, audit records, and system configuration. It does not currently expose certificate/document requests, fee/payment, library, or application-history workflows. Those terms are documented for consistency when the corresponding services exist, but are not presented as operational links.
