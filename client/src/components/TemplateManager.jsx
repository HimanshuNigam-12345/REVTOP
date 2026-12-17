import { useState } from "react";
import { createTranslator } from "../i18n/translations.js";

export default function TemplateManager({
  user,
  language = "en",
  templates = [],
  onCreate,
  onDelete,
  onRequestAuth
}) {
  const t = createTranslator(language);
  const [templateName, setTemplateName] = useState("");
  const [templateText, setTemplateText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!user) {
    return (
      <section className="panel-card">
        <h2>Prompt Templates</h2>
        <p className="empty-state">
          Sign in to create and manage custom AI question/summary prompt templates.
        </p>
        <div style={{ textAlign: "center" }}>
          <button type="button" className="btn-primary" onClick={onRequestAuth}>
            Sign In to Manage Templates
          </button>
        </div>
      </section>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      await onCreate({ templateName, templateText });
      setTemplateName("");
      setTemplateText("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel-card" aria-label="Prompt Templates">
      <h2>{t("templatesHeading")}</h2>
      {error && <div className="alert-banner error">{error}</div>}

      <form onSubmit={handleSubmit} style={{ marginBottom: "1.25rem" }}>
        <div className="form-field">
          <label htmlFor="tpl-name">{t("templateName")}</label>
          <input
            id="tpl-name"
            type="text"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            placeholder="e.g. Exam Drill Focus"
            required
          />
        </div>
        <div className="form-field">
          <label htmlFor="tpl-text">{t("promptInstructions")}</label>
          <textarea
            id="tpl-text"
            rows={3}
            value={templateText}
            onChange={(e) => setTemplateText(e.target.value)}
            placeholder="Describe how AI should frame questions and summaries..."
            required
          />
        </div>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? t("saving") : t("saveTemplate")}
        </button>
      </form>

      {templates.length === 0 ? (
        <p className="empty-state">No templates found yet.</p>
      ) : (
        templates.map((tpl) => (
          <article key={tpl.id} className="question-card">
            <div className="question-meta">
              <div className="btn-row">
                <strong>{tpl.templateName}</strong>
                <span className={`pill ${tpl.isDefault ? "" : "red"}`}>
                  {tpl.isDefault ? "Built-in" : "Custom"}
                </span>
              </div>
              {!tpl.isDefault && (
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => onDelete(tpl.id)}
                >
                  Delete
                </button>
              )}
            </div>
            <p style={{ margin: 0, fontSize: "0.92rem", color: "var(--text-secondary)" }}>
              {tpl.templateText}
            </p>
          </article>
        ))
      )}
    </section>
  );
}
