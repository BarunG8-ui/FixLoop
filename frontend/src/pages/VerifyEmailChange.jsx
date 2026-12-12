import { useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";

export default function VerifyEmailChange() {
  const [token] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const value = params.get("token") || "";
    window.history.replaceState({}, document.title, window.location.pathname);
    return value;
  });
  const [status, setStatus] = useState("ready");
  const [message, setMessage] = useState("");

  const verify = async () => {
    setStatus("working");
    try {
      const response = await api.post("/auth/email-change/confirm", { token });
      setMessage(response.data?.message || "Email address updated. Please sign in again.");
      setStatus("done");
    } catch (error) {
      setMessage(error.response?.data?.message || "This verification link is invalid or has expired.");
      setStatus("error");
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>Verify email change</h1>
        {status === "ready" && <><p>Confirm that you want to use this new email address for FixLoop.</p><button type="button" onClick={verify} disabled={!token}>Confirm email change</button></>}
        {status === "working" && <p>Verifying your new email address…</p>}
        {(status === "done" || status === "error") && <><p role="status">{message}</p><Link to="/login">Continue to sign in</Link></>}
      </section>
    </main>
  );
}
