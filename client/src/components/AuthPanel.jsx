import { useState } from "react";
import { api } from "../api/client.js";
import { createTranslator } from "../i18n/translations.js";

export default function AuthPanel({ language = "en", onAuthSuccess, onCancel }) {
  const t = createTranslator(language);
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data =
        mode === "register"
          ? await api.register({ username, password, firstName, lastName })
          : await api.login({ username, password });
      onAuthSuccess(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel-card" aria-label="Account Authentication">
      <div className="btn-row" style={{ justifyContent: "space-between", marginBottom: "0.75rem" }}>
        <h2 style={{ margin: 0 }}>
          {mode === "login" ? t("loginTitle") : t("registerTitle")}
        </h2>
        <div className="btn-row">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setError("");
            }}
          >
            {mode === "login" ? "Need an account? Register" : "Already registered? Login"}
          </button>
          {onCancel && (
            <button type="button" className="btn-secondary" onClick={onCancel}>
              Close
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert-banner error">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="grid-2">
          <div className="form-field">
            <label htmlFor="auth-username">{t("username")}</label>
            <input
              id="auth-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. ada_lovelace"
              required
            />
          </div>
          <div className="form-field">
            <label htmlFor="auth-password">{t("password")}</label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              required
            />
          </div>
        </div>

        {mode === "register" && (
          <div className="grid-2">
            <div className="form-field">
              <label htmlFor="auth-firstname">{t("firstName")}</label>
              <input
                id="auth-firstname"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Optional"
              />
            </div>
            <div className="form-field">
              <label htmlFor="auth-lastname">{t("lastName")}</label>
              <input
                id="auth-lastname"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Optional"
              />
            </div>
          </div>
        )}

        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting
            ? "Please wait..."
            : mode === "login"
              ? t("loginBtn")
              : t("createAccountBtn")}
        </button>
      </form>
    </section>
  );
}
