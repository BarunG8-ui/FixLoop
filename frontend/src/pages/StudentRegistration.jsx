import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api, { getApiErrorMessage } from "../services/api";
import {
  getRegistrationPasswordValidation,
  updateRegistrationField,
} from "../utils/passwordConfirmation";

const CURRENT_YEAR = new Date().getFullYear();
const initial = { firstName: "", lastName: "", email: "", phone: "", institutionalId: "", department: "", course: "", admissionYear: "", password: "", confirmPassword: "" };

export default function StudentRegistration() {
  const [form, setForm] = useState(initial);
  const [options, setOptions] = useState({ departments: [], courses: [], enabled: true, requireEmailVerification: null });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const requestInProgress = useRef(false);
  const [passwordValidationAttempted, setPasswordValidationAttempted] = useState(false);
  useEffect(() => { api.get("/auth/registration-options").then(({ data }) => setOptions(data.data)).catch(() => setError("Registration options are unavailable right now.")).finally(() => setLoading(false)); }, []);
  const courses = useMemo(() => options.courses.filter((course) => !form.department || String(course.department) === form.department || String(course.department?._id) === form.department), [options.courses, form.department]);
  function update(event) {
    const { name, value } = event.target;
    setForm((current) => updateRegistrationField(current, name, value));
    if (name === "password" || name === "confirmPassword") setError("");
  }
  const passwordValidation = getRegistrationPasswordValidation(form.password, form.confirmPassword);
  async function submit(event) {
    event.preventDefault(); setError(""); setMessage("");
    setPasswordValidationAttempted(true);
    if (!passwordValidation.lengthValid) { setError("Password must be at least 8 characters and no more than 72 UTF-8 bytes."); return; }
    if (!passwordValidation.matches) return;
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    setBusy(true);
    try {
      const fields = { ...form };
      const admissionYear = fields.admissionYear;
      delete fields.admissionYear;
      const response = await api.post("/auth/register", { ...fields, admissionYear: admissionYear ? Number(admissionYear) : undefined });
      setMessage(response.data.message || (options.requireEmailVerification === true
        ? "Student account registered. Check your email to verify your account."
        : "Student account registered. You can sign in now."));
      setForm(initial);
      setPasswordValidationAttempted(false);
    } catch (err) { setError(getApiErrorMessage(err, "Unable to register. Please try again.")); }
    finally { requestInProgress.current = false; setBusy(false); }
  }
  return <main className="account-setup-page"><section className="account-setup-card registration-card"><div className="account-setup-brand"><span>F</span><div><strong>FixLoop</strong><small>INSTITUTIONAL SERVICES</small></div></div><p className="account-setup-eyebrow">STUDENT ACCOUNT</p><h1>Create your account</h1><p>Register with your student details.{options.requireEmailVerification === true ? " You’ll need to verify your email before signing in." : options.requireEmailVerification === false ? " You can sign in after registration, subject to account approval." : ""}</p>{loading ? <p role="status">Loading registration options…</p> : !options.enabled ? <div className="account-setup-alert error" role="status">Student registration is currently closed.</div> : <form onSubmit={submit}>
    <label htmlFor="reg-first">First name</label><input id="reg-first" name="firstName" autoComplete="given-name" minLength="2" maxLength="50" required value={form.firstName} onChange={update} />
    <label htmlFor="reg-last">Last name</label><input id="reg-last" name="lastName" autoComplete="family-name" minLength="1" maxLength="50" required value={form.lastName} onChange={update} />
    <label htmlFor="reg-email">Email</label><input id="reg-email" name="email" type="email" autoComplete="email" maxLength="254" required value={form.email} onChange={update} />
    <label htmlFor="reg-phone">Phone</label><input id="reg-phone" name="phone" type="tel" autoComplete="tel" maxLength="20" value={form.phone} onChange={update} />
    <label htmlFor="reg-id">Student ID / registration number</label><input id="reg-id" name="institutionalId" maxLength="80" value={form.institutionalId} onChange={update} />
    <label htmlFor="reg-department">Department</label><select id="reg-department" name="department" value={form.department} onChange={update}><option value="">Select department (optional)</option>{options.departments.map((item) => <option key={item._id} value={item._id}>{item.name} ({item.code})</option>)}</select>
    <label htmlFor="reg-course">Course</label><select id="reg-course" name="course" value={form.course} onChange={update}><option value="">Select course (optional)</option>{courses.map((item) => <option key={item._id} value={item._id}>{item.name} ({item.code})</option>)}</select>
    <label htmlFor="reg-year">Admission year</label><input id="reg-year" name="admissionYear" type="number" min="1900" max={CURRENT_YEAR + 1} value={form.admissionYear} onChange={update} />
    <label htmlFor="reg-password">Password</label><input id="reg-password" name="password" type="password" autoComplete="new-password" minLength="8" maxLength="72" required value={form.password} onChange={update} /><small>At least 8 characters.</small>
    <label htmlFor="reg-confirm">Confirm password</label><input id="reg-confirm" name="confirmPassword" type="password" autoComplete="new-password" minLength="8" maxLength="72" required value={form.confirmPassword} onChange={update} />
    {passwordValidationAttempted && !passwordValidation.matches && <div className="account-setup-alert error" role="alert">Passwords do not match.</div>}{error && <div className="account-setup-alert error" role="alert">{error}</div>}{message && <div className="account-setup-alert success" role="status">{message}</div>}
    <button disabled={busy}>{busy ? "Creating account…" : "Register"}</button>
  </form>}<Link className="account-setup-back" to="/login">Already registered? Sign in</Link></section></main>;
}
