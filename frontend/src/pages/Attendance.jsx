import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CalendarCheck2, RefreshCw, Save, TriangleAlert } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";
import { getTimetable } from "../services/timetableService";
import { createAttendanceSession, getAttendanceOverview, getAttendanceRoster, getAttendanceSessions, getAttendanceSubjects, getMyAttendance, updateAttendanceSession } from "../services/attendanceService";
import "./Attendance.css";

const STATUSES = ["present", "absent", "late", "excused"];
const localDate = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
const asId = (value) => String(value?._id || value || "");
const readable = (value) => value ? value[0].toUpperCase() + value.slice(1) : "—";

export default function Attendance() {
  const { user, hasPermission } = useAuth();
  const roles = useMemo(() => (user?.roles || []).map((role) => typeof role === "string" ? role : role?.slug || role?.name || ""), [user?.roles]);
  const canMark = hasPermission("attendance:mark") && !roles.includes("admin");
  const canAnalyze = hasPermission("attendance:analytics");
  const isStudent = roles.includes("student");
  const title = isStudent ? "My attendance" : roles.includes("teacher") ? "Class attendance" : roles.includes("department_head") ? "Department attendance" : "Institution attendance";

  const [subjects, setSubjects] = useState([]); const [roster, setRoster] = useState([]); const [classes, setClasses] = useState([]);
  const [overview, setOverview] = useState(null); const [studentData, setStudentData] = useState(null); const [history, setHistory] = useState([]); const [pages, setPages] = useState(1);
  const [studentSubjectOptions, setStudentSubjectOptions] = useState([]); const [studentSemesterOptions, setStudentSemesterOptions] = useState([]);
  const [subjectId, setSubjectId] = useState(""); const [semesterId, setSemesterId] = useState(""); const [classSessionId, setClassSessionId] = useState(""); const [date, setDate] = useState(localDate());
  const [subjectFilter, setSubjectFilter] = useState(""); const [semesterFilter, setSemesterFilter] = useState(""); const [studentPage, setStudentPage] = useState(1);
  const [marks, setMarks] = useState({}); const [existingSession, setExistingSession] = useState(null);
  const [loading, setLoading] = useState(true); const [rosterLoading, setRosterLoading] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState(""); const [notice, setNotice] = useState("");

  const selectedSubject = useMemo(() => subjects.find((item) => String(item._id) === subjectId), [subjects, subjectId]);

  const loadPrimaryData = useCallback(async () => {
    setLoading(true); setError("");
    try {
      if (isStudent) {
        const result = await getMyAttendance({ subject: subjectFilter || undefined, semester: semesterFilter || undefined, page: studentPage, limit: 30 });
        setStudentData(result.data || null);
        setStudentSubjectOptions((current) => [...new Map([...current, ...(result.data?.subjects || [])].map((item) => [asId(item.subject), item])).values()]);
        setStudentSemesterOptions((current) => [...new Map([...current, ...(result.data?.subjects || []).map((item) => item.semester).filter(Boolean)].map((item) => [asId(item), item])).values()]);
        setPages(result.data?.pagination?.totalPages || 1);
      } else if (canAnalyze) {
        const result = await getAttendanceOverview(); setOverview(result.data || null);
      }
      if ((canMark && !roles.includes("principal")) || roles.includes("department_head")) {
        const result = await getAttendanceSessions({ subject: subjectId || undefined, semester: semesterId || undefined, from: date || undefined, to: date || undefined, page: 1, limit: 30 });
        setHistory(result.data?.sessions || []);
        const found = (result.data?.sessions || []).find((item) => asId(item.subject) === subjectId && asId(item.classSession) === classSessionId);
        if (found) {
          setExistingSession(found);
          setMarks(Object.fromEntries(found.attendance.map((entry) => [asId(entry.student), { status: entry.status, remarks: entry.remarks || "" }])));
        } else if (canMark && subjectId) { setExistingSession(null); setMarks({}); }
      }
    } catch (requestError) { setError(getApiErrorMessage(requestError, "Unable to load attendance data.")); }
    finally { setLoading(false); }
  }, [canAnalyze, canMark, classSessionId, date, isStudent, roles, semesterFilter, semesterId, studentPage, subjectFilter, subjectId]);

  useEffect(() => { loadPrimaryData(); }, [loadPrimaryData]);
  useEffect(() => {
    if (!canMark && !roles.includes("department_head")) return;
    let cancelled = false;
    getAttendanceSubjects().then((result) => { if (!cancelled) setSubjects(result.data?.subjects || []); }).catch((requestError) => { if (!cancelled) setError(getApiErrorMessage(requestError, "Unable to load assigned subjects.")); });
    return () => { cancelled = true; };
  }, [canMark, roles]);
  useEffect(() => {
    if (!canMark || !subjectId || !semesterId) { setRoster([]); setClasses([]); return; }
    let cancelled = false; setRosterLoading(true);
    Promise.all([getAttendanceRoster(subjectId, semesterId), getTimetable({ course: asId(selectedSubject?.course), semester: semesterId, limit: 100 })])
      .then(([students, timetable]) => {
        if (cancelled) return;
        setRoster(students.data?.students || []);
        setClasses((timetable.data?.records || []).filter((item) => asId(item.subject) === subjectId));
      }).catch((requestError) => { if (!cancelled) setError(getApiErrorMessage(requestError, "Unable to load the authorized class roster.")); })
      .finally(() => { if (!cancelled) setRosterLoading(false); });
    return () => { cancelled = true; };
  }, [canMark, selectedSubject?.course, semesterId, subjectId]);

  function setMark(studentId, key, value) { setMarks((current) => ({ ...current, [studentId]: { ...(current[studentId] || {}), [key]: value } })); }
  function markAll(status) { setMarks(Object.fromEntries(roster.map((student) => [student._id, { status, remarks: marks[student._id]?.remarks || "" }]))); }
  const allMarked = roster.length > 0 && roster.every((student) => STATUSES.includes(marks[student._id]?.status));

  async function saveAttendance(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const attendance = roster.map((student) => ({ student: student._id, status: marks[student._id]?.status, remarks: marks[student._id]?.remarks || "" }));
    try {
      const payload = { attendance };
      let response;
      if (existingSession?._id) response = await updateAttendanceSession(existingSession._id, payload);
      else response = await createAttendanceSession({ subject: subjectId, semester: semesterId, date, classSession: classSessionId || null, attendance });
      setNotice(response.message || "Attendance saved.");
      await loadPrimaryData();
    } catch (requestError) { setError(getApiErrorMessage(requestError, "Unable to save attendance.")); }
    finally { setSaving(false); }
  }

  function downloadDepartmentReport() {
    const quote = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const rows = [["Report generated", new Date().toISOString()], ["Sessions", overview?.sessions ?? 0], ["Attendance rate", overview?.percentage == null ? "" : `${overview.percentage}%`], ["Absent marks", overview?.absent ?? 0], [], ["Student ID", "Student", "Subject", "Attendance percentage"], ...(overview?.lowAttendanceStudents || []).map((student) => [student.studentNumber, `${student.firstName || ""} ${student.lastName || ""}`.trim(), `${student.subject?.code || ""} ${student.subject?.name || ""}`.trim(), `${student.percentage}%`])];
    const csv = rows.map((row) => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "department-attendance-report.csv"; anchor.click(); URL.revokeObjectURL(url);
  }

  const studentSubjects = studentData?.subjects || [];
  const studentRecords = studentData?.records || [];

  return <main className="attendance-page">
    <header className="attendance-header"><Link to="/dashboard"><ArrowLeft size={17} /> Dashboard</Link><div><span>ACADEMIC SERVICES</span><h1><CalendarCheck2 size={25} /> {title}</h1><p>Attendance records stored with the class, subject, semester and faculty session.</p></div><button onClick={loadPrimaryData} disabled={loading} aria-label="Refresh attendance"><RefreshCw size={16} /></button></header>
    {notice && <p className="attendance-notice" role="status">{notice}</p>}{error && <p className="attendance-error" role="alert">{error}</p>}

    {loading && !studentData && !overview && !canMark ? <p className="attendance-state" role="status">Loading attendance…</p> : null}
    {isStudent && <>
      {studentData?.summary?.lowAttendance && <p className="attendance-warning" role="alert"><TriangleAlert size={17} /> Your overall attendance is below 75%. Contact your department for support.</p>}
      <section className="attendance-stats"><Stat label="Attendance" value={studentData?.summary?.percentage == null ? "—" : `${studentData.summary.percentage}%`} /><Stat label="Present / late" value={(studentData?.summary?.present || 0) + (studentData?.summary?.late || 0)} /><Stat label="Absent" value={studentData?.summary?.absent ?? "—"} /><Stat label="Sessions counted" value={studentData?.summary?.sessions ?? "—"} /></section>
      <section className="attendance-panel"><header><h2>Subject attendance</h2><div className="attendance-filters"><select value={subjectFilter} aria-label="Filter by subject" onChange={(event) => { setSubjectFilter(event.target.value); setStudentPage(1); }}><option value="">All subjects</option>{studentSubjectOptions.map((item) => <option key={asId(item.subject)} value={asId(item.subject)}>{item.subject?.code} · {item.subject?.name}</option>)}</select><select value={semesterFilter} aria-label="Filter by semester" onChange={(event) => { setSemesterFilter(event.target.value); setStudentPage(1); }}><option value="">All semesters</option>{studentSemesterOptions.map((item) => <option key={asId(item)} value={asId(item)}>{item.name}</option>)}</select></div></header>
        {loading ? <p className="attendance-state" role="status">Loading your attendance…</p> : studentSubjects.length ? <div className="attendance-table-wrap"><table><thead><tr><th>Subject</th><th>Semester</th><th>Present / Late</th><th>Absent</th><th>Excused</th><th>Percentage</th></tr></thead><tbody>{studentSubjects.map((item) => <tr key={`${item.subject?._id}-${item.semester?._id}`}><td>{item.subject?.code} · {item.subject?.name}</td><td>{item.semester?.name || "—"}</td><td>{item.present} / {item.late}</td><td>{item.absent}</td><td>{item.excused}</td><td><span className={item.lowAttendance ? "attendance-low" : "attendance-good"}>{item.percentage == null ? "—" : `${item.percentage}%`}{item.lowAttendance ? " · Low" : ""}</span></td></tr>)}</tbody></table></div> : <p className="attendance-state">No attendance records have been saved for your enrolled subjects.</p>}</section>
      <section className="attendance-panel"><header><h2>Attendance history</h2><span>{studentRecords.length} records on this page</span></header>{studentRecords.length ? <div className="attendance-table-wrap"><table><thead><tr><th>Date</th><th>Subject</th><th>Semester</th><th>Status</th><th>Class</th></tr></thead><tbody>{studentRecords.map((record) => <tr key={record._id}><td>{new Date(record.date).toLocaleDateString()}</td><td>{record.subject?.code} · {record.subject?.name}</td><td>{record.semester?.name}</td><td><span className={`attendance-status ${record.status}`}>{readable(record.status)}</span></td><td>{record.classSession?.room || "—"}</td></tr>)}</tbody></table></div> : <p className="attendance-state">No history matches these filters.</p>}<Pager page={studentPage} pages={pages} onPage={setStudentPage} /></section>
    </>}

    {!isStudent && canAnalyze && <><section className="attendance-stats"><Stat label="Class sessions" value={overview?.sessions ?? "—"} /><Stat label="Attendance rate" value={overview?.percentage == null ? "—" : `${overview.percentage}%`} /><Stat label="Absent marks" value={overview?.absent ?? "—"} /><Stat label="Low-attendance student subjects" value={overview?.lowAttendanceCount ?? "—"} /></section>{roles.includes("department_head") && <div className="attendance-report-action"><button className="attendance-report-button" onClick={downloadDepartmentReport}>Download department report</button></div>}</>}
    {!isStudent && overview?.lowAttendanceStudents?.length > 0 && <section className="attendance-panel"><header><div><h2>Students needing follow-up</h2><span>Authorized classes only</span></div></header><div className="attendance-table-wrap"><table><thead><tr><th>Student ID</th><th>Student</th><th>Subject</th><th>Attendance</th></tr></thead><tbody>{overview.lowAttendanceStudents.map((student, index) => <tr key={`${student.studentNumber}-${student.subject?._id}-${index}`}><td>{student.studentNumber}</td><td>{student.firstName} {student.lastName}</td><td>{student.subject?.code} · {student.subject?.name}</td><td><span className="attendance-low">{student.percentage}%</span></td></tr>)}</tbody></table></div></section>}

    {!isStudent && !canMark && <section className="attendance-panel"><header><h2>Attendance sessions</h2><span>{overview?.sessions ?? 0} recorded sessions</span></header><p className="attendance-state">Session-level student records are restricted to faculty and department scopes. Use the aggregate overview for institutional monitoring.</p></section>}

    {!isStudent && (canMark || roles.includes("department_head")) && <section className="attendance-panel"><header><h2>Recent class sessions</h2><span>Sessions visible to your role</span></header>{history.length ? <div className="attendance-table-wrap"><table><thead><tr><th>Date</th><th>Subject</th><th>Class</th><th>Faculty</th><th>Marked</th></tr></thead><tbody>{history.map((session) => <tr key={session._id}><td>{new Date(session.date).toLocaleDateString()}</td><td>{session.subject?.code} · {session.subject?.name}</td><td>{session.course?.name} · {session.semester?.name}</td><td>{session.faculty?.firstName || "—"} {session.faculty?.lastName || ""}</td><td>{session.attendance?.length || 0}</td></tr>)}</tbody></table></div> : <p className="attendance-state">No attendance sessions match the selected filters.</p>}</section>}

    {!isStudent && canMark && <section className="attendance-panel attendance-mark-panel"><header><div><h2>Mark class attendance</h2><p>Select an assigned subject and session. Every active enrolled student must receive a status.</p></div></header><div className="attendance-session-filters"><label>Subject<select value={subjectId} onChange={(event) => { const subject = subjects.find((item) => item._id === event.target.value); setSubjectId(event.target.value); setSemesterId(asId(subject?.semester)); setClassSessionId(""); setMarks({}); setExistingSession(null); }}><option value="">Select subject</option>{subjects.map((item) => <option key={item._id} value={item._id}>{item.code} · {item.name} — {item.course?.name} / {item.semester?.name}</option>)}</select></label><label>Date<input type="date" value={date} onChange={(event) => { setDate(event.target.value); setExistingSession(null); setMarks({}); }} /></label><label>Class session<select value={classSessionId} onChange={(event) => { setClassSessionId(event.target.value); setExistingSession(null); setMarks({}); }}><option value="">No timetable slot</option>{classes.map((item) => <option key={item._id} value={item._id}>{item.dayOfWeek} · {item.startTime}–{item.endTime} · {item.room}</option>)}</select></label></div>
      {subjectId && <>{rosterLoading ? <p className="attendance-state" role="status">Loading enrolled class roster…</p> : roster.length ? <form onSubmit={saveAttendance}><div className="attendance-bulk"><span>{roster.length} enrolled students</span><button type="button" onClick={() => markAll("present")}>Mark all present</button><button type="button" onClick={() => markAll("absent")}>Mark all absent</button></div><div className="attendance-table-wrap"><table><thead><tr><th>Student ID</th><th>Name</th><th>Attendance</th><th>Remarks</th></tr></thead><tbody>{roster.map((student) => <tr key={student._id}><td>{student.studentNumber}</td><td>{student.firstName} {student.lastName}</td><td><select required value={marks[student._id]?.status || ""} onChange={(event) => setMark(student._id, "status", event.target.value)}><option value="">Choose…</option>{STATUSES.map((status) => <option key={status} value={status}>{readable(status)}</option>)}</select></td><td><input maxLength="300" aria-label={`Remarks for ${student.studentNumber}`} value={marks[student._id]?.remarks || ""} onChange={(event) => setMark(student._id, "remarks", event.target.value)} /></td></tr>)}</tbody></table></div><button className="attendance-save" disabled={saving || !allMarked}><Save size={16} />{saving ? "Saving…" : existingSession ? "Update attendance" : "Save attendance"}</button></form> : <p className="attendance-state">No active enrolled students were found for this class and semester.</p>}</>}
    </section>}

    {!isStudent && !canMark && !canAnalyze && <p className="attendance-state">This account has no attendance services assigned.</p>}
  </main>;
}

function Stat({ label, value }) { return <article><span>{label}</span><strong>{value}</strong></article>; }
function Pager({ page, pages, onPage }) { return <footer className="attendance-pager"><span>Page {page} of {pages}</span><div><button disabled={page <= 1} onClick={() => onPage((value) => value - 1)}>Previous</button><button disabled={page >= pages} onClick={() => onPage((value) => value + 1)}>Next</button></div></footer>; }
