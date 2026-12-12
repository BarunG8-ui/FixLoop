import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Plus, Search, Pencil, Power, RefreshCw, ArrowLeft } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { createTimetableEntry, deactivateTimetableEntry, getTimetable, updateTimetableEntry } from "../services/timetableService";
import { getAcademicRecords } from "../services/academicService";
import { getApiErrorMessage } from "../services/api";
import "./Timetable.css";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const BLANK = { subject: "", course: "", semester: "", dayOfWeek: "monday", startTime: "09:00", endTime: "10:00", room: "" };
const dayName = (day) => day ? day[0].toUpperCase() + day.slice(1) : "";

export default function Timetable() {
  const { user, hasPermission } = useAuth();
  const canManage = hasPermission("timetable:manage");
  const roles = (user?.roles || []).map((role) => typeof role === "string" ? role : role?.slug || role?.name || "");
  const primaryRole = roles.includes("student") ? "Student timetable" : roles.includes("teacher") ? "Teaching timetable" : "Academic timetable";
  const [records, setRecords] = useState([]); const [options, setOptions] = useState({ subjects: [], courses: [], semesters: [] });
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const [search, setSearch] = useState(""); const [dayOfWeek, setDayOfWeek] = useState(""); const [page, setPage] = useState(1); const [pages, setPages] = useState(1);
  const [formOpen, setFormOpen] = useState(false); const [editing, setEditing] = useState(null); const [form, setForm] = useState(BLANK);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await getTimetable({ search: search.trim() || undefined, dayOfWeek: dayOfWeek || undefined, page, limit: 50 });
      setRecords(result.data?.records || []); setPages(result.data?.pagination?.totalPages || 1);
    } catch (requestError) { setError(getApiErrorMessage(requestError, "Unable to load timetable.")); }
    finally { setLoading(false); }
  }, [dayOfWeek, page, search]);

  useEffect(() => { const timer = setTimeout(load, 250); return () => clearTimeout(timer); }, [load]);
  useEffect(() => {
    if (!canManage) return;
    let cancelled = false;
    Promise.all([
      getAcademicRecords("subjects", { limit: 100, status: "active" }),
      getAcademicRecords("courses", { limit: 100, status: "active" }),
      getAcademicRecords("semesters", { limit: 100 }),
    ]).then(([subjects, courses, semesters]) => {
      if (!cancelled) setOptions({ subjects: subjects.data?.records || [], courses: courses.data?.records || [], semesters: semesters.data?.records || [] });
    }).catch((requestError) => { if (!cancelled) setError(getApiErrorMessage(requestError, "Unable to load timetable form options.")); });
    return () => { cancelled = true; };
  }, [canManage]);

  const sortedRecords = useMemo(() => [...records].sort((a, b) => DAYS.indexOf(a.dayOfWeek) - DAYS.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime)), [records]);
  function openCreate() { setEditing(null); setForm(BLANK); setError(""); setFormOpen(true); }
  function openEdit(record) { setEditing(record); setForm({ subject: record.subject?._id || "", course: record.course?._id || "", semester: record.semester?._id || "", dayOfWeek: record.dayOfWeek, startTime: record.startTime, endTime: record.endTime, room: record.room }); setError(""); setFormOpen(true); }
  async function submit(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      if (editing) await updateTimetableEntry(editing._id, form); else await createTimetableEntry(form);
      setFormOpen(false); setNotice(editing ? "Schedule updated." : "Schedule created."); await load();
    } catch (requestError) { setError(getApiErrorMessage(requestError, "Unable to save schedule.")); }
    finally { setSaving(false); }
  }
  async function deactivate(record) {
    if (!window.confirm(`Remove ${record.subject?.code || "this class"} from the active timetable?`)) return;
    setError(""); setNotice("");
    try { await deactivateTimetableEntry(record._id); setNotice("Schedule entry deactivated."); await load(); }
    catch (requestError) { setError(getApiErrorMessage(requestError, "Unable to deactivate schedule.")); }
  }

  return <main className="timetable-page">
    <header className="timetable-header"><Link to="/dashboard" aria-label="Back to dashboard"><ArrowLeft size={18} /> Dashboard</Link><div><span>ACADEMIC SERVICES</span><h1><CalendarDays size={25} /> {primaryRole}</h1><p>Class schedules from the institutional timetable.</p></div>{canManage && <button className="timetable-primary" onClick={openCreate}><Plus size={17} /> Add class</button>}</header>
    {notice && <p className="timetable-notice" role="status">{notice}</p>}{error && !formOpen && <p className="timetable-error" role="alert">{error}</p>}
    <section className="timetable-panel"><div className="timetable-toolbar"><label><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search subject, course or room" /></label><select aria-label="Filter by day" value={dayOfWeek} onChange={(event) => { setDayOfWeek(event.target.value); setPage(1); }}><option value="">All days</option>{DAYS.map((day) => <option key={day} value={day}>{dayName(day)}</option>)}</select><button onClick={load} aria-label="Refresh timetable"><RefreshCw size={16} /></button></div>
      {loading ? <p className="timetable-state" role="status">Loading timetable…</p> : sortedRecords.length === 0 ? <div className="timetable-state"><h2>No classes found</h2><p>The timetable has no matching authorized class entries.</p></div> : <div className="timetable-list">{sortedRecords.map((record) => <article className="timetable-entry" key={record._id}><div className="timetable-time"><strong>{record.startTime}–{record.endTime}</strong><span>{dayName(record.dayOfWeek)}</span></div><div className="timetable-subject"><strong>{record.subject?.code} · {record.subject?.name}</strong><span>{record.course?.code} · {record.course?.name} · {record.semester?.name}</span></div><div className="timetable-room"><span>{record.room}</span><small>{record.course?.department?.name}</small></div>{canManage && <div className="timetable-actions"><button onClick={() => openEdit(record)} aria-label="Edit schedule"><Pencil size={16} /></button><button onClick={() => deactivate(record)} aria-label="Deactivate schedule"><Power size={16} /></button></div>}</article>)}</div>}
      <footer className="timetable-pagination"><span>Page {page} of {pages}</span><div><button disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>Previous</button><button disabled={page >= pages} onClick={() => setPage((n) => n + 1)}>Next</button></div></footer>
    </section>
    {formOpen && <div className="timetable-backdrop"><section className="timetable-modal" role="dialog" aria-modal="true" aria-labelledby="timetable-form-title"><header><h2 id="timetable-form-title">{editing ? "Edit class schedule" : "Add class schedule"}</h2><button type="button" onClick={() => setFormOpen(false)} aria-label="Close">×</button></header><form onSubmit={submit}><div className="timetable-form-grid"><label>Subject<select required value={form.subject} onChange={(event) => { const subject = options.subjects.find((item) => item._id === event.target.value); setForm((current) => ({ ...current, subject: event.target.value, course: subject?.course?._id || "", semester: subject?.semester?._id || "" })); }}><option value="">Select subject</option>{options.subjects.map((subject) => <option key={subject._id} value={subject._id}>{subject.code} · {subject.name}</option>)}</select></label><label>Course<select required value={form.course} onChange={(event) => setForm((current) => ({ ...current, course: event.target.value }))}><option value="">Select course</option>{options.courses.map((course) => <option key={course._id} value={course._id}>{course.code} · {course.name}</option>)}</select></label><label>Semester<select required value={form.semester} onChange={(event) => setForm((current) => ({ ...current, semester: event.target.value }))}><option value="">Select semester</option>{options.semesters.map((semester) => <option key={semester._id} value={semester._id}>{semester.name} · {semester.academicYear?.name}</option>)}</select></label><label>Day<select required value={form.dayOfWeek} onChange={(event) => setForm((current) => ({ ...current, dayOfWeek: event.target.value }))}>{DAYS.map((day) => <option key={day} value={day}>{dayName(day)}</option>)}</select></label><label>Start time<input type="time" required value={form.startTime} onChange={(event) => setForm((current) => ({ ...current, startTime: event.target.value }))} /></label><label>End time<input type="time" required value={form.endTime} onChange={(event) => setForm((current) => ({ ...current, endTime: event.target.value }))} /></label><label>Room<input required maxLength="80" value={form.room} onChange={(event) => setForm((current) => ({ ...current, room: event.target.value }))} /></label></div>{error && <p role="alert" className="timetable-error">{error}</p>}<footer><button type="button" onClick={() => setFormOpen(false)}>Cancel</button><button className="timetable-primary" disabled={saving}>{saving ? "Saving…" : "Save schedule"}</button></footer></form></section></div>}
  </main>;
}
