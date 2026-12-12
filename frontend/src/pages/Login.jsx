
import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  LockKeyhole,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  GraduationCap,
  Building2,
} from "lucide-react";
import { Link } from "react-router-dom";

import api, { getApiErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import "./Login.css";

function getRoleHome(user) {
  const roles = (user?.roles || [])
    .map((role) => {
      if (typeof role === "string") return role;
      if (role && typeof role === "object") {
        return role.slug || role.name || role.key || role.role || "";
      }
      return "";
    })
    .filter(Boolean)
    .map((role) => String(role).toLowerCase().replaceAll(" ", "_"));

  if (roles.includes("admin")) return "/admin/dashboard";
  if (roles.includes("sqa_officer")) return "/sqa/dashboard";

  // All other authorized roles use their permission-filtered role dashboard.
  return "/dashboard";
}

export default function Login() {
  const navigate = useNavigate();
  const { setSession } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resetNotice, setResetNotice] = useState("");
  const requestInProgress = useRef(false);

  async function handleLogin(event) {
    event.preventDefault();

    setError("");

    if (!email.trim() || !password) {
      setError("Enter your institutional email and password.");
      return;
    }
    if (requestInProgress.current) return;
    requestInProgress.current = true;

    setLoading(true);

    try {
      // Do not destroy an existing session before credentials
      // have been successfully verified.
      const response = await api.post("/auth/login", {
        email: email.trim().toLowerCase(),
        password,
      });

      const payload =
        response.data?.data ??
        response.data?.result ??
        response.data;

      const token = payload?.token;
      const user = payload?.user;

      if (
        typeof token !== "string" ||
        !token.trim() ||
        !user ||
        !Array.isArray(user.roles) ||
        user.roles.length === 0
      ) {
        throw new Error(
          "The authentication server returned an invalid account response."
        );
      }

      if (user.accountStatus !== "active") {
        throw new Error(
          "Your institutional account is not active."
        );
      }

      // The backend determines roles. Never trust a role
      // selected from the login screen.
      setSession(token, user);
      setPassword("");

      navigate(getRoleHome(user), { replace: true });
    } catch (err) {
      console.error("FixLoop authentication error:", err);

      setError(getApiErrorMessage(err, "Unable to sign in. Please verify your credentials."));
    } finally {
      requestInProgress.current = false;
      setLoading(false);
    }
  }

  async function requestPasswordReset() {
    setError(""); setResetNotice("");
    if (!email.trim()) { setError("Enter your institutional email first."); return; }
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    try { const response = await api.post("/auth/password-reset/request", { email: email.trim().toLowerCase() }); setResetNotice(response.data?.message || "If an eligible account exists, a reset email has been sent."); }
    catch (err) { setError(getApiErrorMessage(err, "Unable to request a password reset.")); }
    finally { requestInProgress.current = false; }
  }

  async function resendVerification() {
    setError(""); setResetNotice("");
    if (!email.trim()) { setError("Enter your email address first."); return; }
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    try { const response = await api.post("/auth/resend-verification", { email: email.trim().toLowerCase() }); setResetNotice(response.data?.message || "If verification is needed, a new link has been sent."); }
    catch (err) { setError(getApiErrorMessage(err, "Unable to resend verification email.")); }
    finally { requestInProgress.current = false; }
  }

  return (
    <main className="fixloop-login">
      <section className="login-brand-panel">
        <div className="login-brand">
          <div className="login-brand-mark">F</div>
          <div>
            <h1>FixLoop</h1>
            <span>INSTITUTIONAL SERVICES</span>
          </div>
        </div>

        <div className="login-brand-content">
          <span className="login-eyebrow">
            ONE INSTITUTION. ONE CONNECTED PLATFORM.
          </span>

          <h2>
            Better governance.
            <br />
            Better campus experiences.
          </h2>

          <p>
            A unified institutional platform for grievance
            redressal, academic administration, quality
            assurance and campus operations.
          </p>
        </div>

        <div className="login-brand-footer">
          <ShieldCheck size={17} />
          Secure institutional access
        </div>
      </section>

      <section className="login-form-panel">
        <div className="login-form-container">
          <div className="login-mobile-brand">
            <div className="login-brand-mark">F</div>
            <strong>FixLoop</strong>
          </div>

          <span className="login-eyebrow">
            INSTITUTIONAL PORTAL
          </span>

          <h2>Welcome back</h2>

          <p className="login-description">
            Sign in using your registered institutional account.
          </p>

          <form onSubmit={handleLogin}>
            <label htmlFor="login-email">
              Institutional email
            </label>

            <div className="login-input-wrap">
              <Mail size={19} />
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                placeholder="name@institution.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <label htmlFor="login-password">
              Password
            </label>

            <div className="login-input-wrap">
              <LockKeyhole size={19} />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <button
                type="button"
                className="login-password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={
                  showPassword ? "Hide password" : "Show password"
                }
              >
                {showPassword ? (
                  <EyeOff size={18} />
                ) : (
                  <Eye size={18} />
                )}
              </button>
            </div>

            <button type="button" className="login-forgot-link" onClick={requestPasswordReset}>Forgot password?</button>
            <button type="button" className="login-forgot-link" onClick={resendVerification}>Resend verification email</button>
            {resetNotice && <div className="login-reset-notice" role="status">{resetNotice}</div>}

            {error && (
              <div className="login-error" role="alert">
                {error}
              </div>
            )}

            <button
              className="login-submit"
              type="submit"
              disabled={loading}
            >
              {loading ? "Authenticating..." : "Sign in securely"}
              {!loading && <ArrowRight size={19} />}
            </button>
          </form>

          <p className="login-registration-link">New student? <Link to="/register">Create an account</Link></p>

          <div className="login-security-note">
            <ShieldCheck size={18} />
            <span>
              Your access is determined by your verified
              institutional role and permissions.
            </span>
          </div>

          <div className="login-role-note">
            <div>
              <GraduationCap size={19} />
              Student access
            </div>
            <div>
              <Building2 size={19} />
              Management and staff access
            </div>
          </div>

          <footer className="login-footer">
            © {new Date().getFullYear()} FixLoop Institutional
            Services
          </footer>
        </div>
      </section>
    </main>
  );
}
