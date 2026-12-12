
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import api, { getApiErrorMessage } from "../services/api";

export default function VerifyEmail() {
  const [token] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const value = params.get("token") || "";

    window.history.replaceState(
      {},
      document.title,
      window.location.pathname
    );

    return value;
  });

  const [status, setStatus] = useState("ready");
  const [message, setMessage] = useState("");
  const requestInProgress = useRef(false);

  const verifyEmail = async () => {
    if (requestInProgress.current) return;
    if (!token) {
      setStatus("error");
      setMessage("Verification token is missing.");
      return;
    }

    setStatus("loading");
    requestInProgress.current = true;

    try {
      const response = await api.post("/auth/verify-email", {
        token,
      });

      setStatus("success");
      setMessage(
        response.data?.message ||
        "Your email has been verified successfully."
      );
    } catch (error) {
      setStatus("error");
      setMessage(getApiErrorMessage(error, "Verification failed. Your link may have expired."));
    } finally { requestInProgress.current = false; }
  };

  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>Verify your email</h1>

        {status === "ready" && (
          <>
            <p>
              Confirm your email address to activate
              your FixLoop student account.
            </p>

            <button
              type="button"
              onClick={verifyEmail}
              disabled={!token}
            >
              Verify email
            </button>

            {!token && (
              <p role="alert">
                Verification token is missing.
              </p>
            )}
          </>
        )}

        {status === "loading" && (
          <p role="status">
            Verifying your email address...
          </p>
        )}

        {(status === "success" || status === "error") && (
          <>
            <p role="status">{message}</p>

            <Link to="/login">
              Continue to login
            </Link>
          </>
        )}
      </section>
    </main>
  );
}
