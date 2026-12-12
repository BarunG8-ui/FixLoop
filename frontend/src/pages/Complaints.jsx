import { useCallback, useEffect, useRef, useState } from "react";
import { createComplaint, getComplaints, getComplaintById, getComplaintCategories, sendComplaintReminder } from "../services/complaintService";
import { useAuth } from "../context/AuthContext";
import { connectSocket } from "../services/socket";
import { GRIEVANCE_TERMINOLOGY, STUDENT_TERMINOLOGY } from "../terminology";

const CATEGORIES = ["academic", "examinations_results", "admission", "fee_refund", "scholarship", "hostel_infrastructure", "faculty_staff", "harassment_discrimination", "ragging", "general_institutional"];
const createIdempotencyKey = () => globalThis.crypto?.randomUUID?.() || `fl-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function Complaints() {
  const { token, user } = useAuth();
  const handledRealtimeEvents = useRef(new Set());
  const submissionKey = useRef(null);
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState(CATEGORIES.map(slug => ({ slug, label: slug.replaceAll("_", " ") })));
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ title: "", description: "", category: "academic", priority: "medium", stakeholderCategory: "", incidentDate: "", location: "", requestedResolution: "" });
  const [step, setStep] = useState(1);
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const first = await getComplaints({ page: 1, limit: 100 });
      const all = first?.data?.complaints || [];
      const pages = Number(first?.data?.pagination?.totalPages) || 1;
      for (let page = 2; page <= pages; page += 1) {
        const result = await getComplaints({ page, limit: 100 });
        all.push(...(result?.data?.complaints || []));
      }
      setItems(all); setError("");
    }
    catch (e) { setError(e.response?.data?.message || "Unable to load your complaints."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { getComplaintCategories().then(result => setCategories(result?.data?.categories || [])).catch(() => {}); }, []);
  useEffect(() => {
    if (!token) return undefined;
    const socket = connectSocket(token);
    if (!socket) return undefined;
    const isDuplicate = event => {
      if (!event?.eventId) return false;
      if (handledRealtimeEvents.current.has(event.eventId)) return true;
      handledRealtimeEvents.current.add(event.eventId);
      if (handledRealtimeEvents.current.size > 500) handledRealtimeEvents.current.clear();
      return false;
    };
    const onStatus = (event) => {
      if (isDuplicate(event)) return;
      setNotice(`Grievance ${event?.complaintNumber || ""} status updated: ${String(event?.status || "updated").replaceAll("_", " ")}.`);
      refresh();
      if (selected?._id && selected._id.toString() === event?.complaintId?.toString()) getComplaintById(selected._id).then(result => setSelected(result?.data?.complaint || selected)).catch(() => {});
    };
    const onAssigned = (event) => { if (isDuplicate(event)) return; setNotice(`Grievance ${event?.complaintNumber || ""} was assigned to a designated nodal officer.`); refresh(); };
    const onCreated = (event) => { if (isDuplicate(event)) return; setNotice(`A new grievance ${event?.complaintNumber || ""} is available in your department.`); refresh(); };
    const onUpdated = (event) => { if (isDuplicate(event)) return; setNotice(`Grievance ${event?.complaintNumber || ""} was updated.`); refresh(); };
    const onReminder = (event) => { if (isDuplicate(event)) return; setNotice(`Reminder: grievance ${event?.complaintNumber || ""} is approaching its resolution due date.`); };
    socket.on("complaint:status_changed", onStatus);
    socket.on("complaint:assigned", onAssigned);
    socket.on("complaint:created", onCreated);
    socket.on("complaint:updated", onUpdated);
    socket.on("complaint:reminder", onReminder);
    return () => { socket.off("complaint:status_changed", onStatus); socket.off("complaint:assigned", onAssigned); socket.off("complaint:created", onCreated); socket.off("complaint:updated", onUpdated); socket.off("complaint:reminder", onReminder); };
  }, [token, refresh, selected]);

  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try { submissionKey.current ||= createIdempotencyKey(); const result = await createComplaint(form, submissionKey.current); submissionKey.current = createIdempotencyKey(); setNotice(`${result?.duplicate ? "This grievance was already received." : "Grievance submitted."} ${GRIEVANCE_TERMINOLOGY.referenceId}: ${result?.data?.complaint?.complaintNumber || "created"}`); setForm({ title: "", description: "", category: "academic", priority: "medium", stakeholderCategory: "", incidentDate: "", location: "", requestedResolution: "" }); setStep(1); setDeclarationAccepted(false); await refresh(); }
    catch (e) { setError(e.response?.data?.message || "Unable to submit your complaint."); }
    finally { setSaving(false); }
  };

  const continueForm = () => {
    const invalid = step === 1
      ? !form.stakeholderCategory || form.title.trim().length < 5 || !form.category
      : form.description.trim().length < 10;
    if (invalid) { setError(step === 1 ? "Choose your stakeholder category and enter a subject of at least 5 characters." : "Enter a description of at least 10 characters."); return; }
    setError(""); setStep(value => value + 1);
  };

  const open = async (item) => {
    try { const result = await getComplaintById(item._id); setSelected(result?.data?.complaint || null); setError(""); }
    catch (e) { setError(e.response?.data?.message || "Unable to open complaint."); }
  };

  const sendReminder = async () => {
    if (!selected?._id) return;
    try { await sendComplaintReminder(selected._id); setNotice("Your reminder was recorded."); const result = await getComplaintById(selected._id); setSelected(result?.data?.complaint || selected); await refresh(); }
    catch (e) { setError(e.response?.data?.message || "Unable to send reminder."); }
  };

  return <main className="student-complaints">
    <header><p>FIXLOOP · {STUDENT_TERMINOLOGY.grievanceRedressal.toUpperCase()}</p><h1>{STUDENT_TERMINOLOGY.grievanceRedressal}</h1><span>Submit a grievance and track its progress using your reference ID.</span></header>
    {error && <p role="alert" className="sc-error">{error}</p>}{notice && <p role="status" className="sc-notice">{notice}</p>}
    <section className="sc-card"><h2>Register a grievance</h2><p>Step {step} of 3 · {step === 1 ? "Stakeholder information" : step === 2 ? "Grievance particulars" : "Review and declaration"}</p><form onSubmit={submit}>
      {step === 1 && <>
        <label>Stakeholder category<select required value={form.stakeholderCategory} onChange={e => setForm({ ...form, stakeholderCategory: e.target.value })}><option value="">Choose category</option>{(user?.roles || []).includes("student") && <option value="students">Students</option>}{(user?.roles || []).includes("teacher") && <option value="teaching_faculty">Teaching Faculty</option>}{(user?.roles || []).includes("staff") && <option value="non_teaching_staff">Non-Teaching Staff</option>}{(user?.roles || []).some(role => ["admin", "principal", "department_head"].includes(role)) && <option value="institutional_representative">Institutional Representative</option>}</select></label>
        <label>Full name<input readOnly value={[user?.firstName, user?.lastName].filter(Boolean).join(" ")} /></label><label>Email address<input readOnly value={user?.email || ""} /></label><label>Contact number<input readOnly value={user?.phone || "Not provided in account"} /></label>
        <label>{GRIEVANCE_TERMINOLOGY.particulars}<input required minLength="5" maxLength="150" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label>Grievance category<select required value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>{categories.map(c => <option key={c.slug} value={c.slug}>{c.label}</option>)}</select></label>
      </>}
      {step === 2 && <>
        <label>Incident date (if applicable)<input type="date" value={form.incidentDate} onChange={e => setForm({ ...form, incidentDate: e.target.value })} /></label>
        <label>Relevant location (if applicable)<input maxLength="200" value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} /></label>
        <label className="sc-wide">Detailed description<textarea required minLength="10" maxLength="5000" rows="6" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
        <label className="sc-wide">Requested resolution (optional)<textarea maxLength="1000" rows="3" value={form.requestedResolution} onChange={e => setForm({ ...form, requestedResolution: e.target.value })} /></label>
      </>}
      {step === 3 && <div className="sc-review"><h3>Review your grievance</h3><p><b>Stakeholder:</b> {form.stakeholderCategory.replaceAll("_", " ")}</p><p><b>Subject:</b> {form.title}</p><p><b>Category:</b> {categories.find(item => item.slug === form.category)?.label || form.category}</p><p><b>Description:</b> {form.description}</p>{form.incidentDate && <p><b>Incident date:</b> {form.incidentDate}</p>}{form.location && <p><b>Location:</b> {form.location}</p>}{form.requestedResolution && <p><b>Requested resolution:</b> {form.requestedResolution}</p>}<label className="sc-declaration"><input type="checkbox" required checked={declarationAccepted} onChange={e => setDeclarationAccepted(e.target.checked)} /> I confirm that this information is accurate and acknowledge that it will be used to review this grievance.</label></div>}
      <div className="sc-form-actions">{step > 1 && <button type="button" className="sc-secondary" onClick={() => setStep(value => value - 1)}>Back</button>}{step < 3 ? <button type="button" onClick={continueForm}>Continue</button> : <button disabled={saving || !declarationAccepted}>{saving ? "Submitting…" : "Submit grievance"}</button>}</div>
    </form>{form.category === "ragging" && <aside className="sc-ragging" role="note"><b>Separate Anti-Ragging reporting route</b><p>FixLoop uses a restricted institutional workflow. For official national reporting, submit through the separate <a href="https://www.antiragging.in/" target="_blank" rel="noreferrer">Anti-Ragging portal</a>. If anyone is in immediate danger, call the National Anti-Ragging Helpline at <a href="tel:18001805522">1800-180-5522</a>.</p></aside>}</section>
    <section className="sc-card"><h2>{STUDENT_TERMINOLOGY.grievanceTracking}</h2>{loading ? <p>Loading…</p> : items.length === 0 ? <p>No grievances submitted yet.</p> : <div className="sc-list">{items.map(item => <button key={item._id} onClick={() => open(item)}><strong>{item.title}</strong><span>{GRIEVANCE_TERMINOLOGY.referenceId}: {item.complaintNumber} · {item.status.replaceAll("_", " ")} · {item.category}</span></button>)}</div>}</section>
    {selected && <section className="sc-card"><button className="sc-close" onClick={() => setSelected(null)}>Close details</button><h2>{GRIEVANCE_TERMINOLOGY.referenceId}: {selected.complaintNumber}</h2><h3>{selected.title}</h3><p>{selected.description}</p><p><b>Status:</b> {selected.status.replaceAll("_", " ")} · <b>Priority:</b> {selected.priority}</p>{selected.dueAt && <p><b>{GRIEVANCE_TERMINOLOGY.dueDate}:</b> {new Date(selected.dueAt).toLocaleDateString()}</p>}{selected.resolution && <p><b>Resolution:</b> {selected.resolution}</p>}{selected.rejectionReason && <p><b>Update:</b> {selected.rejectionReason}</p>}{!['resolved','rejected','closed'].includes(selected.status) && <button className="sc-remind" onClick={sendReminder}>Send a reminder</button>}<h3>{GRIEVANCE_TERMINOLOGY.actionHistory}</h3>{(selected.history || []).map(h => <article key={h._id}><b>{h.action.replaceAll("_", " ")}</b><p>{h.description}</p><small>{h.actorType === "system" ? "System" : [h.performedBy?.firstName, h.performedBy?.lastName].filter(Boolean).join(" ") || "Institution staff"} · {new Date(h.createdAt).toLocaleString()}</small></article>)}</section>}
    <style>{`.student-complaints{max-width:980px;margin:40px auto;padding:24px;color:#172033;font-family:system-ui,sans-serif}.student-complaints header{margin-bottom:24px}.student-complaints header p{color:#3563d8;font-weight:700}.student-complaints h1{margin:6px 0}.sc-card{background:white;border:1px solid #dce3ed;border-radius:14px;padding:22px;margin:18px 0;box-shadow:0 8px 24px #1527470b}.sc-card form{display:grid;grid-template-columns:1fr 1fr;gap:14px}.sc-card label{display:grid;gap:6px;font-weight:600}.sc-card input,.sc-card select,.sc-card textarea{border:1px solid #cbd5e1;border-radius:8px;padding:10px;font:inherit}.sc-wide,.sc-review{grid-column:1/-1}.sc-review{padding:14px;background:#f7f9fc;border-radius:8px}.sc-review h3{margin-top:0}.sc-declaration{display:flex!important;align-items:flex-start;grid-column:1/-1}.sc-declaration input{margin-top:4px}.sc-form-actions{display:flex;grid-column:1/-1;gap:10px}.sc-card form button,.sc-close,.sc-remind{padding:10px 16px;border:0;border-radius:8px;background:#315bd6;color:white;font-weight:700;cursor:pointer}.sc-card form button:disabled{opacity:.6;cursor:wait}.sc-card form .sc-secondary{background:#fff;color:#172033;border:1px solid #cbd5e1}.sc-close{margin-bottom:14px}.sc-list{display:grid;gap:8px}.sc-list button{display:grid;text-align:left;padding:12px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;cursor:pointer}.sc-list span{color:#526078;margin-top:4px;text-transform:capitalize}.sc-error{color:#9f2020}.sc-notice{color:#17643a}.sc-ragging{margin-top:14px;padding:14px;border-left:4px solid #ae3441;background:#fff3f3}.sc-ragging p{margin-bottom:0}.sc-ragging a{font-weight:700}.sc-card article{border-top:1px solid #e2e8f0;padding:10px 0}.sc-card article p{margin:4px 0}.sc-card article small{color:#64748b}@media(max-width:650px){.student-complaints{margin:10px auto;padding:14px}.sc-card form{grid-template-columns:1fr}.sc-wide,.sc-review{grid-column:auto}}`}</style>
  </main>;
}
