import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { getApiErrorMessage } from "../services/api";

export default function AccountSetup({ reset = false }) {
  const [params] = useSearchParams();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const requestInProgress = useRef(false);

  async function submit(event) {
    event.preventDefault(); setError(""); setMessage("");
    if (password !== confirmation) { setError("Passwords do not match."); return; }
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    setBusy(true);
    try {
      const endpoint = reset ? "/auth/password-reset" : "/auth/accept-invitation";
      const response = await api.post(endpoint, { token: params.get("token"), password, confirmPassword: confirmation });
      setMessage(response.data?.message || "Your account is ready."); setPassword(""); setConfirmation("");
    } catch (err) { setError(getApiErrorMessage(err, "Unable to complete account setup.")); }
    finally { requestInProgress.current = false; setBusy(false); }
  }

  return <main className="account-setup-page"><section className="account-setup-card"><div className="account-setup-brand"><span>F</span><div><strong>FixLoop</strong><small>INSTITUTIONAL SERVICES</small></div></div><p className="account-setup-eyebrow">SECURE ACCOUNT SETUP</p><h1>{reset ? "Reset your password" : "Complete your account"}</h1><p>{reset ? "Choose a new password for your institutional account." : "Set a password to activate your institutional account."}</p><form onSubmit={submit}><label htmlFor="setup-password">New password</label><input id="setup-password" type="password" minLength="8" maxLength="72" autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} /><small>Use at least 8 characters.</small><label htmlFor="setup-confirm">Confirm password</label><input id="setup-confirm" type="password" minLength="8" maxLength="72" autoComplete="new-password" required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />{error && <div className="account-setup-alert error" role="alert">{error}</div>}{message && <div className="account-setup-alert success" role="status">{message} <Link to="/login">Go to sign in</Link></div>}<button disabled={busy || !params.get("token")}>{busy ? "Processing…" : reset ? "Reset password" : "Activate account"}</button>{!params.get("token") && <div className="account-setup-alert error" role="alert">This link is missing its security token. Request a new email from your administrator.</div>}</form><Link className="account-setup-back" to="/login">Return to sign in</Link></section></main>;
}
