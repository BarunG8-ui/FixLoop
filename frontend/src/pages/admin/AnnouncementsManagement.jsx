import { useCallback, useEffect, useState } from "react";
import AdminSidebar from "../../components/admin/AdminSidebar";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import { getAnnouncements, createAnnouncement, updateAnnouncement, publishAnnouncement, deleteAnnouncement } from "../../services/announcementService";
import "./AnnouncementsManagement.css";

const roles = ["student", "teacher", "staff", "principal", "department_head", "event_coordinator", "anti_ragging_council", "sqa_officer", "admin"];
const blank = { title: "", message: "", audienceRoles: [], department: "", expiresAt: "" };
const messageOf = (error) => error?.response?.data?.message || error?.message || "Unable to complete this action.";

export default function AnnouncementsManagement() {
  const { hasPermission, logout } = useAuth();
  const [items, setItems] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1, limit: 10 });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canPublish = hasPermission("announcements:publish");
  const canDelete = hasPermission("announcements:delete");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getAnnouncements({ page, limit: pagination.limit, search, status });
      setItems(result.data?.announcements || []);
      setPagination((previous) => ({ ...previous, ...(result.data?.pagination || {}) }));
    } catch (err) { setError(messageOf(err)); }
    finally { setLoading(false); }
  }, [page, pagination.limit, search, status]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get("/departments", { params: { status: "active", limit: 100 } }).then((response) => setDepartments(response.data?.data?.departments || [])).catch(() => setDepartments([])); }, []);

  const openNew = () => { setEditing(null); setForm(blank); setError(""); };
  const openEdit = (item) => {
    setEditing(item);
    setForm({ title: item.title, message: item.message, audienceRoles: item.audienceRoles || [], department: item.department?._id || "", expiresAt: item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 16) : "" });
  };
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const payload = { ...form, department: form.department || null, expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null };
    try {
      if (editing) await updateAnnouncement(editing._id, payload);
      else await createAnnouncement(payload);
      setEditing(null); setForm(blank); setNotice(editing ? "Announcement updated." : "Draft announcement created."); await load();
    } catch (err) { setError(messageOf(err)); }
    finally { setSaving(false); }
  };
  const publish = async (item) => {
    setError(""); setNotice("");
    try { await publishAnnouncement(item._id); setNotice("Announcement published."); await load(); }
    catch (err) { setError(messageOf(err)); }
  };
  const remove = async (item) => {
    if (!window.confirm(`Delete “${item.title}”?`)) return;
    try { await deleteAnnouncement(item._id); setNotice("Announcement deleted."); await load(); }
    catch (err) { setError(messageOf(err)); }
  };
  const toggleRole = (role) => setForm((previous) => ({ ...previous, audienceRoles: previous.audienceRoles.includes(role) ? previous.audienceRoles.filter((value) => value !== role) : [...previous.audienceRoles, role] }));

  return <div className="announcements-page"><AdminSidebar activePath="/admin/announcements" onLogout={async () => { await logout(); window.location.replace("/login"); }} /><main className="announcements-main">
    <header className="announcements-heading"><div><span>COMMUNICATIONS</span><h1>Announcements</h1><p>Draft and publish updates to role and department audiences.</p></div></header>
    {error && <div className="announcements-alert error" role="alert">{error}</div>}{notice && <div className="announcements-alert success" role="status">{notice}</div>}
    <section className="announcements-editor"><h2>{editing ? "Edit announcement" : "Create announcement"}</h2><form onSubmit={submit}>
      <label>Title<input maxLength={150} required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
      <label>Message<textarea maxLength={5000} rows={4} required value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} /></label>
      <label>Department audience<select value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })}><option value="">All departments</option>{departments.map((department) => <option key={department._id} value={department._id}>{department.name}</option>)}</select></label>
      <fieldset><legend>Role audience <small>(leave empty for all roles)</small></legend><div className="announcement-role-grid">{roles.map((role) => <label key={role}><input type="checkbox" checked={form.audienceRoles.includes(role)} onChange={() => toggleRole(role)} />{role.replaceAll("_", " ")}</label>)}</div></fieldset>
      <label>Optional expiry<input type="datetime-local" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} /></label>
      <div className="announcements-form-actions"><button type="button" onClick={openNew}>Clear</button><button className="announcements-primary" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Save draft"}</button></div>
    </form></section>
    <section className="announcements-list"><div className="announcements-list-tools"><input type="search" placeholder="Search announcements" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></div>
      {loading ? <p>Loading announcements…</p> : items.length === 0 ? <p>No announcements found.</p> : items.map((item) => <article className="announcement-admin-card" key={item._id}><div><span className={`announcement-admin-status ${item.status}`}>{item.status}</span><h3>{item.title}</h3><p>{item.message}</p><small>{item.department?.name || "All departments"} · {item.audienceRoles?.length ? item.audienceRoles.join(", ") : "All roles"}</small></div><div className="announcement-admin-actions">{item.status !== "published" && <button onClick={() => openEdit(item)}>Edit</button>}{canPublish && item.status === "draft" && <button onClick={() => publish(item)}>Publish</button>}{canDelete && <button className="danger" onClick={() => remove(item)}>Delete</button>}</div></article>)}
      <footer className="announcements-pagination"><span>{pagination.total} announcements</span><button disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button><span>Page {page} of {Math.max(pagination.totalPages, 1)}</span><button disabled={page >= pagination.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</button></footer>
    </section>
  </main></div>;
}
