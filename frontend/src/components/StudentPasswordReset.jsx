// Student password-reset form; sends verification and password-change requests to the authentication API.
import React, { useState } from "react";
import api from "../api";

// Renders the student-only request-code and reset-password form states.
function StudentPasswordReset({
  initialEmail = "",
  emailLocked = false,
  onCancel,
  onComplete,
}) {
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Requests a password-reset code for the student's verified email address.
  async function requestCode(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const response = await api.post("/auth/student-password/request-reset", {
        email,
      });
      setCodeSent(true);
      setOtp("");
      setMessage(response.data.message);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to send a password reset code.",
      );
    } finally {
      setLoading(false);
    }
  }

  // Sends the reset code and new password to the backend for verification.
  async function resetPassword(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await api.post("/auth/student-password/reset", { email, otp, password });
      setCompleted(true);
      setMessage("Password updated. You can now sign in with your new password.");
      onComplete?.();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to reset the password.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className={emailLocked ? "panel student-password-reset" : "student-password-reset"}>
      <h2>{emailLocked ? "Set or reset your password" : "Reset your password"}</h2>
      <p className="muted">
        We’ll send a one-time code to your registered student email address.
      </p>
      {error && <div className="error" role="alert">{error}</div>}
      {message && <div className="success-message" role="status">{message}</div>}

      {!completed && !codeSent && (
        <form onSubmit={requestCode}>
          <label>
            Registered email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              readOnly={emailLocked}
              required
            />
          </label>
          <div className="form-actions">
            <button className="primary" type="submit" disabled={loading}>
              {loading ? "Sending code..." : "Send verification code"}
            </button>
            {onCancel && (
              <button className="ghost" type="button" onClick={onCancel} disabled={loading}>
                Back to login
              </button>
            )}
          </div>
        </form>
      )}

      {!completed && codeSent && (
        <form onSubmit={resetPassword}>
          <label>
            Six-digit verification code
            <input
              type="text"
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
            />
          </label>
          <label>
            New password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <label>
            Confirm new password
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <div className="form-actions">
            <button
              className="primary"
              type="submit"
              disabled={loading || otp.length !== 6}
            >
              {loading ? "Updating password..." : "Verify code and update password"}
            </button>
            <button
              className="ghost"
              type="button"
              onClick={requestCode}
              disabled={loading}
            >
              Resend code
            </button>
            {onCancel && (
              <button className="ghost" type="button" onClick={onCancel} disabled={loading}>
                Back to login
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}

export default StudentPasswordReset;
