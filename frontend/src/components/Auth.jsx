// Handles sign-in, session persistence, OTP/password-reset navigation, and role-based route protection.
import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import api from "../api";
import StudentPasswordReset from "./StudentPasswordReset";

// Renders login, student verification, and password-recovery flows for the public entry point.
function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpRequired, setOtpRequired] = useState(false);
  const [passwordReset, setPasswordReset] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  // Stores the authenticated user and returns to the page selected for their role.
  function completeLogin(data) {
    localStorage.setItem("acadexa_token", data.token);
    localStorage.setItem("acadexa_user", JSON.stringify(data.user));
    nav(`/${data.user.role.toLowerCase()}`);
  }

  // Sends the email/password form to the backend login endpoint.
  async function submit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const r = await api.post("/auth/login", { email, password });
      if (r.data.requiresOtp) {
        setOtpRequired(true);
        setMessage("A verification code was sent to your registered email.");
      } else {
        completeLogin(r.data);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Login failed. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  // Submits the student's one-time code to finish a protected login.
  async function verifyOtp(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const r = await api.post("/auth/verify-student-otp", { email, otp });
      completeLogin(r.data);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to verify the code. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  // Requests a replacement verification code from the backend.
  async function resendOtp() {
    setError("");
    setMessage("");
    setResending(true);
    try {
      const r = await api.post("/auth/login", { email, password });
      if (r.data.requiresOtp)
        setMessage("A new verification code was sent to your registered email.");
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to resend the code. Please try again.",
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand">Acadexa</div>
        <h1>Sign in to Acadexa</h1>
        <p className="muted">
          Use your registered email and password. We’ll open the right portal
          for your account.
        </p>
        {error && <div className="error">{error}</div>}
        {message && <div className="success-message" role="status">{message}</div>}
        {passwordReset ? (
          <StudentPasswordReset
            initialEmail={email}
            onCancel={() => setPasswordReset(false)}
            onComplete={() => {
              setPasswordReset(false);
              setPassword("");
              setMessage("Password updated. Sign in with your new password.");
            }}
          />
        ) : otpRequired ? (
          <>
            <p className="muted">
              Enter the six-digit code sent to {email}.
            </p>
            <form onSubmit={verifyOtp}>
              <label>
                Email verification code
                <input
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                />
              </label>
              <button
                className="primary"
                disabled={loading || resending || otp.length !== 6}
              >
                {loading ? "Verifying..." : "Verify and login"}
              </button>
              <button
                className="auth-back"
                type="button"
                onClick={resendOtp}
                disabled={loading || resending}
              >
                {resending ? "Sending..." : "Resend code"}
              </button>
              <button
                className="auth-back"
                type="button"
                disabled={loading || resending}
                onClick={() => {
                  setOtpRequired(false);
                  setOtp("");
                  setError("");
                  setMessage("");
                }}
              >
                Use a different account
              </button>
            </form>
          </>
        ) : (
          <form onSubmit={submit}>
            <label>
              Email
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                autoComplete="username"
                required
              />
            </label>
            <label>
              Password
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button className="primary" disabled={loading}>
              {loading ? "Signing in..." : "Login"}
            </button>
            <button
              className="auth-back"
              type="button"
              onClick={() => {
                setError("");
                setMessage("");
                setPasswordReset(true);
              }}
              disabled={loading}
            >
              Forgot password?
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

// Reads the cached user profile used by the shared navigation and role-specific screens.
function getStoredUser() {
  try {
    const user = JSON.parse(localStorage.getItem("acadexa_user") || "null");
    return user && typeof user === "object" && typeof user.role === "string"
      ? user
      : null;
  } catch {
    return null;
  }
}

// Redirects signed-out or wrong-role users away from protected routes.
function Guard({ role, children }) {
  const u = getStoredUser();
  const token = localStorage.getItem("acadexa_token");
  if (!token || !u || u.role !== role)
    return <Navigate to="/login" replace />;
  return children;
}

export { Login, Guard, getStoredUser };
