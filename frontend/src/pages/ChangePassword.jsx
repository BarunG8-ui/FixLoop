import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { getApiErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";

export default function ChangePassword() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const requestInProgress = useRef(false);
  async function submit(event) {
    event.preventDefault(); setError("");
    if (form.newPassword !== form.confirmPassword) { setError("New passwords do not match."); return; }
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    setBusy(true);
    try { await api.post("/auth/change-password", form); await logout(); navigate("/login", { replace: true }); }
    catch (err) { setError(getApiErrorMessage(err, "Unable to change password.")); }
    finally { requestInProgress.current = false; setBusy(false); }
  }
  return <main className="account-setup-page"><section className="account-setup-card"><h1>Change password</h1><p>Choose a new password for your FixLoop account.</p><form onSubmit={submit}><label htmlFor="current-password">Current password</label><input id="current-password" type="password" autoComplete="current-password" required value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} /><label htmlFor="new-password">New password</label><input id="new-password" type="password" autoComplete="new-password" minLength="8" maxLength="72" required value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} /><label htmlFor="confirm-password">Confirm new password</label><input id="confirm-password" type="password" autoComplete="new-password" minLength="8" maxLength="72" required value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} />{error && <div className="account-setup-alert error" role="alert">{error}</div>}<button disabled={busy}>{busy ? "Updating…" : "Change password"}</button></form><Link className="account-setup-back" to="/dashboard">Return to dashboard</Link></section></main>;
}
