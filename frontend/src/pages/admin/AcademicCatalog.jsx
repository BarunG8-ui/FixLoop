import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Plus, Search, Pencil, Power, RefreshCw, BookOpen, Eye } from "lucide-react";
import AdminSidebar from "../../components/admin/AdminSidebar";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import { createAcademicRecord, deactivateAcademicRecord, getAcademicRecords, updateAcademicRecord } from "../../services/academicService";
import "./AcademicCatalog.css";

const fields = {
  "academic-years": { title: "Academic Years", columns: ["name", "startDate", "endDate", "status", "isCurrent"], fields: [{ name: "name", label: "Year name", required: true }, { name: "startDate", label: "Start date", type: "date", required: true }, { name: "endDate", label: "End date", type: "date", required: true }, { name: "status", label: "Status", type: "select", options: ["planned", "active", "completed"], required: true }, { name: "isCurrent", label: "Current academic year", type: "checkbox" }] },
  semesters: { title: "Semesters", columns: ["name", "number", "academicYear.name", "startDate", "endDate", "status"], fields: [{ name: "name", label: "Semester name", required: true }, { name: "number", label: "Number", type: "number", required: true }, { name: "academicYear", label: "Academic year", type: "academic-years", required: true }, { name: "startDate", label: "Start date", type: "date", required: true }, { name: "endDate", label: "End date", type: "date", required: true }, { name: "status", label: "Status", type: "select", options: ["planned", "active", "completed"], required: true }] },
  courses: { title: "Courses", columns: ["code", "name", "department.name", "durationYears", "level", "status"], fields: [{ name: "code", label: "Course code", required: true }, { name: "name", label: "Course name", required: true }, { name: "description", label: "Description", type: "textarea" }, { name: "department", label: "Department", type: "departments", required: true }, { name: "durationYears", label: "Duration (years)", type: "number", required: true }, { name: "level", label: "Level", type: "select", options: ["undergraduate", "postgraduate", "doctoral", "certificate", "other"], required: true }, { name: "status", label: "Status", type: "select", options: ["active", "inactive"], required: true }] },
  subjects: { title: "Subjects", columns: ["code", "name", "course.name", "semester.name", "credits", "status"], fields: [{ name: "code", label: "Subject code", required: true }, { name: "name", label: "Subject name", required: true }, { name: "course", label: "Course", type: "courses", required: true }, { name: "semester", label: "Semester", type: "semesters", required: true }, { name: "credits", label: "Credits", type: "number", required: true }, { name: "faculty", label: "Faculty", type: "faculty-multi" }, { name: "status", label: "Status", type: "select", options: ["active", "inactive"], required: true }] },
  "student-profiles": { title: "Student Records", columns: ["studentNumber", "user.firstName", "user.lastName", "department.name", "admissionDate", "status"], fields: [{ name: "user", label: "Student account", type: "students", required: true }, { name: "studentNumber", label: "Student number", required: true }, { name: "department", label: "Department", type: "departments", required: true }, { name: "admissionDate", label: "Admission date", type: "date", required: true }, { name: "dateOfBirth", label: "Date of birth", type: "date" }, { name: "guardianName", label: "Guardian name" }, { name: "guardianEmail", label: "Guardian email", type: "email" }, { name: "guardianPhone", label: "Guardian phone" }, { name: "address", label: "Address", type: "textarea" }, { name: "status", label: "Status", type: "select", options: ["active", "graduated", "withdrawn", "suspended"], required: true }] },
  "faculty-profiles": { title: "Faculty Records", columns: ["employeeNumber", "user.firstName", "user.lastName", "department.name", "designation", "status"], fields: [{ name: "user", label: "Teacher account", type: "teachers", required: true }, { name: "employeeNumber", label: "Employee number", required: true }, { name: "department", label: "Department", type: "departments", required: true }, { name: "designation", label: "Designation", required: true }, { name: "joinedAt", label: "Joined date", type: "date", required: true }, { name: "status", label: "Status", type: "select", options: ["active", "inactive", "on_leave"], required: true }] },
  enrollments: { title: "Enrollments", columns: ["student.studentNumber", "course.name", "academicYear.name", "semester.name", "enrolledAt", "status"], fields: [{ name: "student", label: "Student", type: "student-profiles", required: true }, { name: "course", label: "Course", type: "courses", required: true }, { name: "academicYear", label: "Academic year", type: "academic-years", required: true }, { name: "semester", label: "Semester", type: "semesters", required: true }, { name: "enrolledAt", label: "Enrolled date", type: "date" }, { name: "status", label: "Status", type: "select", options: ["enrolled", "completed", "withdrawn", "deferred"], required: true }] },
};

const relationLabels = { "academic-years": (x) => x.name, semesters: (x) => `${x.name} · ${x.academicYear?.name || ""}`, courses: (x) => `${x.code} · ${x.name}`, departments: (x) => `${x.code} · ${x.name}`, students: (x) => `${x.institutionalId || x.email} · ${x.firstName} ${x.lastName}`, teachers: (x) => `${x.institutionalId || x.email} · ${x.firstName} ${x.lastName}`, "student-profiles": (x) => `${x.studentNumber} · ${x.user?.firstName || ""} ${x.user?.lastName || ""}` };

function getPath(item, path) { return path.split(".").reduce((value, part) => value?.[part], item); }
function displayValue(value) { if (value == null || value === "") return "—"; if (typeof value === "boolean") return value ? "Yes" : "No"; if (/^\d{4}-\d\d-\d\dT/.test(String(value))) return new Date(value).toLocaleDateString(); return String(value); }

export default function AcademicCatalog() {
  const { resource = "academic-years" } = useParams();
  const config = fields[resource];
  const { hasPermission } = useAuth();
  const canManage = hasPermission("academics:manage");
  const [rows, setRows] = useState([]); const [options, setOptions] = useState({});
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false);
  const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const [search, setSearch] = useState(""); const [page, setPage] = useState(1); const [pages, setPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState(""); const [details, setDetails] = useState(null);
  const [modal, setModal] = useState(false); const [editing, setEditing] = useState(null); const [form, setForm] = useState({});

  const load = useCallback(async () => {
    if (!config) return;
    setLoading(true); setError("");
    try { const result = await getAcademicRecords(resource, { page, limit: 20, search: search.trim() || undefined, status: statusFilter || undefined }); setRows(result.data?.records || []); setPages(result.data?.pagination?.totalPages || 1); }
    catch (err) { setError(err.response?.data?.message || "Unable to load academic records."); }
    finally { setLoading(false); }
  }, [config, page, resource, search, statusFilter]);

  useEffect(() => { const timer = setTimeout(load, 250); return () => clearTimeout(timer); }, [load]);
  useEffect(() => { setPage(1); setRows([]); setNotice(""); }, [resource]);

  const relationTypes = useMemo(() => [...new Set((config?.fields || []).map((item) => item.type).filter((type) => ["academic-years", "semesters", "courses", "departments", "students", "teachers", "student-profiles"].includes(type)))], [config]);
  useEffect(() => {
    let cancelled = false;
    async function loadOptions() {
      const next = {};
      try {
        await Promise.all(relationTypes.map(async (type) => {
          let result;
          if (type === "departments") { result = await api.get("/departments", { params: { limit: 100, status: "active" } }); next[type] = result.data?.data?.departments || []; }
          else if (type === "students" || type === "teachers") { result = await api.get(`/academics/people/${type === "students" ? "student" : "teacher"}`, { params: { limit: 100 } }); next[type] = result.data?.data?.users || []; }
          else { result = await getAcademicRecords(type, { limit: 100 }); next[type] = result.data?.records || []; }
        }));
        if (!cancelled) setOptions(next);
      } catch (err) { if (!cancelled) setError(err.response?.data?.message || "Unable to load form options."); }
    }
    if (relationTypes.length) loadOptions();
    return () => { cancelled = true; };
  }, [relationTypes]);

  function openCreate() { const blank = {}; config.fields.forEach((item) => { blank[item.name] = item.type === "checkbox" ? false : item.type === "faculty-multi" ? [] : ""; }); setEditing(null); setForm(blank); setError(""); setModal(true); }
  function openEdit(row) { const values = {}; config.fields.forEach((item) => { const raw = row[item.name]; values[item.name] = item.type === "checkbox" ? Boolean(raw) : item.type === "date" && raw ? new Date(raw).toISOString().slice(0, 10) : Array.isArray(raw) ? raw.map((value) => value?._id || value) : raw?._id || raw || ""; }); setEditing(row); setForm(values); setError(""); setModal(true); }
  function setField(name, value) { setForm((old) => ({ ...old, [name]: value })); }

  async function submit(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const data = { ...form };
    Object.keys(data).forEach((key) => { if (data[key] === "") delete data[key]; });
    try {
      if (editing) await updateAcademicRecord(resource, editing._id, data); else await createAcademicRecord(resource, data);
      setModal(false); setNotice(editing ? "Record updated." : "Record created."); await load();
    } catch (err) { setError(err.response?.data?.message || "Unable to save this record."); }
    finally { setSaving(false); }
  }

  async function deactivate(row) {
    if (!window.confirm(`Deactivate ${row.name || row.code || row.studentNumber || row.employeeNumber || "this record"}?`)) return;
    setError(""); setNotice("");
    try { await deactivateAcademicRecord(resource, row._id); setNotice("Record deactivated."); await load(); }
    catch (err) { setError(err.response?.data?.message || "Unable to deactivate this record."); }
  }

  if (!config) return <main className="academic-page"><AdminSidebar /><section className="academic-content"><h1>Academic setup</h1><p role="alert">Unknown academic module.</p></section></main>;
  return <div className="academic-layout"><AdminSidebar activePath="/admin/academics/academic-years" /><main className="academic-content">
    <header className="academic-header"><div><span>ACADEMIC FOUNDATION</span><h1><BookOpen size={24} /> {config.title}</h1><p>Manage validated records used by student, faculty and teaching workflows.</p></div>{canManage && <button className="academic-primary" onClick={openCreate}><Plus size={17} /> Add record</button>}</header>
    <nav className="academic-tabs" aria-label="Academic modules">{Object.entries(fields).map(([key, value]) => <Link key={key} className={key === resource ? "active" : ""} to={`/admin/academics/${key}`}>{value.title}</Link>)}</nav>
    {notice && <div className="academic-notice" role="status">{notice}</div>}{error && !modal && <div className="academic-error" role="alert">{error}</div>}
    <section className="academic-panel"><div className="academic-toolbar"><label><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder={`Search ${config.title.toLowerCase()}`} /></label><select aria-label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="">All statuses</option>{(config.fields.find((item) => item.name === "status")?.options || ["planned", "active", "completed", "inactive", "enrolled", "withdrawn", "graduated", "suspended", "on_leave", "deferred"]).map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select><button onClick={load} aria-label="Refresh records"><RefreshCw size={16} /></button></div>
      {loading ? <div className="academic-state" role="status">Loading records…</div> : rows.length === 0 ? <div className="academic-state"><h2>No records yet</h2><p>Create the first {config.title.toLowerCase()} record to connect this module.</p></div> : <div className="academic-table-wrap"><table><thead><tr>{config.columns.map((column) => <th key={column}>{column.split(".").at(-1).replace(/([A-Z])/g, " $1")}</th>)}<th>Details</th>{canManage && <th>Actions</th>}</tr></thead><tbody>{rows.map((row) => <tr key={row._id}>{config.columns.map((column) => <td key={column}>{displayValue(getPath(row, column))}</td>)}<td><button onClick={() => setDetails(row)} aria-label="View details"><Eye size={15} /></button></td>{canManage && <td className="academic-actions"><button onClick={() => openEdit(row)} aria-label="Edit"><Pencil size={15} /></button><button onClick={() => deactivate(row)} aria-label="Deactivate"><Power size={15} /></button></td>}</tr>)}</tbody></table></div>}
      <footer className="academic-pagination"><span>Page {page} of {pages}</span><div><button disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>Previous</button><button disabled={page >= pages} onClick={() => setPage((n) => n + 1)}>Next</button></div></footer>
    </section>
  </main>
  {modal && <div className="academic-modal-backdrop" role="presentation"><section className="academic-modal" role="dialog" aria-modal="true" aria-labelledby="academic-form-title"><header><h2 id="academic-form-title">{editing ? "Edit" : "Add"} {config.title.replace(/s$/, "")}</h2><button type="button" onClick={() => setModal(false)} aria-label="Close">×</button></header><form onSubmit={submit}><div className="academic-form-grid">{config.fields.filter((item) => !(editing && item.name === "user")).map((item) => <label key={item.name} className={item.type === "textarea" ? "wide" : ""}>{item.label}{item.type === "textarea" ? <textarea required={item.required} value={form[item.name] ?? ""} onChange={(e) => setField(item.name, e.target.value)} /> : item.type === "checkbox" ? <input type="checkbox" checked={Boolean(form[item.name])} onChange={(e) => setField(item.name, e.target.checked)} /> : item.type === "select" ? <select required={item.required} value={form[item.name] ?? ""} onChange={(e) => setField(item.name, e.target.value)}><option value="">Select…</option>{item.options.map((option) => <option key={option} value={option}>{option.replaceAll("_", " ")}</option>)}</select> : item.type === "faculty-multi" ? <select multiple value={form.faculty || []} onChange={(e) => setField(item.name, [...e.target.selectedOptions].map((option) => option.value))}>{(options.teachers || []).map((option) => <option key={option._id} value={option._id}>{relationLabels.teachers(option)}</option>)}</select> : ["academic-years", "semesters", "courses", "departments", "students", "teachers", "student-profiles"].includes(item.type) ? <select required={item.required} value={form[item.name] ?? ""} onChange={(e) => setField(item.name, e.target.value)}><option value="">Select…</option>{(options[item.type] || []).map((option) => <option key={option._id} value={option._id}>{(relationLabels[item.type] || ((x) => x.name || x._id))(option)}</option>)}</select> : <input required={item.required} type={item.type || "text"} min={item.type === "number" ? "0" : undefined} value={form[item.name] ?? ""} onChange={(e) => setField(item.name, item.type === "number" ? Number(e.target.value) : e.target.value)} />}</label>)}</div>{error && <p className="academic-error" role="alert">{error}</p>}<footer><button type="button" onClick={() => setModal(false)}>Cancel</button><button className="academic-primary" disabled={saving}>{saving ? "Saving…" : "Save record"}</button></footer></form></section></div>}
  {details && <div className="academic-modal-backdrop" role="presentation" onClick={() => setDetails(null)}><section className="academic-modal" role="dialog" aria-modal="true" aria-labelledby="academic-detail-title" onClick={(event) => event.stopPropagation()}><header><h2 id="academic-detail-title">{config.title.replace(/s$/, "")} details</h2><button onClick={() => setDetails(null)} aria-label="Close">×</button></header><dl className="academic-details">{config.columns.map((column) => <div key={column}><dt>{column.split(".").at(-1).replace(/([A-Z])/g, " $1")}</dt><dd>{displayValue(getPath(details, column))}</dd></div>)}</dl></section></div>}
  </div>;
}
