import { useEffect, useState } from "react";
import { createTranslator } from "../i18n/translations.js";
import { POLARITY_THEMES, buildFerrisGradient } from "../styles/themes.js";

export default function PreferencesPanel({
  user,
  preferences,
  analytics,
  spinning,
  onToggleSpin,
  onLivePreviewPreferences,
  onSavePreferences,
  onRefreshAnalytics,
  onRequestAuth
}) {
  const [theme, setTheme] = useState(preferences?.theme || "classic");
  const [language, setLanguage] = useState(preferences?.language || "en");
  const [responseLanguage, setResponseLanguage] = useState(
    preferences?.responseLanguage || preferences?.language || "en"
  );
  const [ferrisDivisions, setFerrisDivisions] = useState(
    preferences?.ferrisDivisions ?? 2
  );
  const [saving, setSaving] = useState(false);

  const tr = createTranslator(language);

  useEffect(() => {
    setTheme(preferences?.theme || "classic");
    setLanguage(preferences?.language || "en");
    setResponseLanguage(
      preferences?.responseLanguage || preferences?.language || "en"
    );
    setFerrisDivisions(preferences?.ferrisDivisions ?? 2);
  }, [preferences]);

  function handleSelectTheme(nextTheme) {
    setTheme(nextTheme);
    onLivePreviewPreferences?.({
      theme: nextTheme,
      language,
      responseLanguage,
      ferrisDivisions
    });
  }

  function handleSelectDivisions(nextDivisions) {
    setFerrisDivisions(nextDivisions);
    onLivePreviewPreferences?.({
      theme,
      language,
      responseLanguage,
      ferrisDivisions: nextDivisions
    });
  }

  function handleSelectLanguage(nextLanguage) {
    setLanguage(nextLanguage);
    onLivePreviewPreferences?.({
      theme,
      language: nextLanguage,
      responseLanguage,
      ferrisDivisions
    });
  }

  function handleSelectResponseLanguage(nextLanguage) {
    setResponseLanguage(nextLanguage);
    onLivePreviewPreferences?.({
      theme,
      language,
      responseLanguage: nextLanguage,
      ferrisDivisions
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!user) {
      onLivePreviewPreferences?.({
        theme,
        language,
        responseLanguage,
        ferrisDivisions
      });
      return;
    }
    setSaving(true);
    try {
      await onSavePreferences({
        theme,
        language,
        responseLanguage,
        ferrisDivisions
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="panel-card" aria-label="User Preferences">
        <h2>{tr("preferencesHeading")}</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label>{tr("colorPaletteLabel")}</label>
            <div
              className="theme-cards-grid"
              role="group"
              aria-label="Color Polarity Palette"
            >
              {POLARITY_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={theme === t.id}
                  data-testid={`theme-card-${t.id}`}
                  className={`theme-card ${theme === t.id ? "active" : ""}`}
                  onClick={() => handleSelectTheme(t.id)}
                >
                  <div className="theme-swatch-bar">
                    <span
                      className="swatch-wheel-preview"
                      style={{
                        backgroundImage: buildFerrisGradient(
                          ferrisDivisions,
                          t.polarityA,
                          t.polarityB,
                          t.polarityMix
                        )
                      }}
                    />
                    <strong>{t.name}</strong>
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                    {t.subtitle}
                  </div>
                  <div className="btn-row" style={{ fontSize: "0.74rem" }}>
                    <span
                      className="pill"
                      style={{ background: `${t.polarityA}22`, color: t.polarityA }}
                    >
                      {t.rightLabel}
                    </span>
                    <span
                      className="pill"
                      style={{ background: `${t.polarityB}22`, color: t.polarityB }}
                    >
                      {t.wrongLabel}
                    </span>
                    <span
                      className="pill"
                      title="Mix accent used on odd wheel divisions (3, 5, 7)"
                      style={{ background: `${t.polarityMix}22`, color: t.polarityMix }}
                    >
                      Mix
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="ferris-divisions-range">
              {tr("ferrisDivisions")}: <strong>{ferrisDivisions}</strong> (2 to 8)
            </label>
            <div className="btn-row">
              <input
                id="ferris-divisions-range"
                type="range"
                min={2}
                max={8}
                step={1}
                value={ferrisDivisions}
                onChange={(e) => handleSelectDivisions(Number(e.target.value))}
                style={{ flex: "1 1 220px" }}
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={onToggleSpin}
              >
                {spinning ? tr("pauseWheel") : tr("spinWheel")}
              </button>
            </div>
          </div>

          <div className="grid-2">
            <div className="form-field">
              <label htmlFor="pref-language">{tr("websiteLanguage")}</label>
              <select
                id="pref-language"
                value={language}
                onChange={(e) => handleSelectLanguage(e.target.value)}
              >
                <option value="en">English (en)</option>
                <option value="es">Español / Spanish (es)</option>
                <option value="fr">Français / French (fr)</option>
                <option value="hi">हिन्दी / Hindi (hi)</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="pref-response-language">
                {tr("responseLanguage")}
              </label>
              <select
                id="pref-response-language"
                value={responseLanguage}
                onChange={(e) => handleSelectResponseLanguage(e.target.value)}
              >
                <option value="en">English (en)</option>
                <option value="es">Español / Spanish (es)</option>
                <option value="fr">Français / French (fr)</option>
                <option value="hi">हिन्दी / Hindi (hi)</option>
              </select>
              <small>{tr("responseLanguageHelp")}</small>
            </div>
          </div>

          {user ? (
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? tr("saving") : tr("updatePreferences")}
            </button>
          ) : (
            <div className="btn-row">
              <span style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>
                {tr("preferencesLiveHint")}
              </span>
              <button type="button" className="btn-primary" onClick={onRequestAuth}>
                {tr("signInRegister")}
              </button>
            </div>
          )}
        </form>
      </section>

      <section className="panel-card" aria-label="Usage Analytics">
        <div className="btn-row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
          <h2 style={{ margin: 0 }}>{tr("usageAnalytics")}</h2>
          {user && (
            <button type="button" className="btn-secondary" onClick={onRefreshAnalytics}>
              {tr("refreshStats")}
            </button>
          )}
        </div>

        {!user ? (
          <p className="empty-state">
            Sign in to view your saved library totals, AI generation counts, and recent activity.
          </p>
        ) : (
          <>
            <div className="grid-3" style={{ marginBottom: "1rem" }}>
              <div className="stat-tile">
                <div className="stat-value">{analytics?.totalGenerations ?? 0}</div>
                <div className="stat-label">{tr("aiGenerationsStat")}</div>
              </div>
              <div className="stat-tile">
                <div className="stat-value">{analytics?.savedItemsCount ?? 0}</div>
                <div className="stat-label">{tr("savedItemsStat")}</div>
              </div>
              <div className="stat-tile">
                <div className="stat-value">{analytics?.customTemplatesCount ?? 0}</div>
                <div className="stat-label">{tr("customTemplatesStat")}</div>
              </div>
            </div>

            {analytics?.recentActions?.length > 0 ? (
              <div>
                <h3 style={{ fontSize: "0.98rem" }}>{tr("recentActivity")}</h3>
                <ul style={{ paddingLeft: "1.2rem", marginBottom: 0, lineHeight: 1.6 }}>
                  {analytics.recentActions.map((entry) => (
                    <li key={entry.id}>
                      <strong>{entry.action}</strong> &mdash;{" "}
                      <span style={{ color: "var(--text-secondary)", fontSize: "0.86rem" }}>
                        {new Date(entry.timestamp).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="empty-state">No recent activity recorded yet.</p>
            )}
          </>
        )}
      </section>
    </>
  );
}
