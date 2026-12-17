import RevtopWordmark from "./RevtopWordmark.jsx";
import { createTranslator } from "../i18n/translations.js";

export default function Navbar({
  user,
  health,
  language = "en",
  activeTab,
  hasSummary,
  questionCount = 0,
  ferrisDivisions = 2,
  spinning = true,
  onToggleSpin,
  onSelectTab,
  onOpenAuth,
  onLogout
}) {
  const t = createTranslator(language);
  const badgeClass = health.loading
    ? "pending"
    : health.status === "ok"
      ? "ok"
      : "error";

  return (
    <header>
      <div className="revtop-topbar">
        <div className="brand-lockup">
          <div>
            <RevtopWordmark />
            <p className="revtop-subtitle">{t("subtitle")}</p>
          </div>
        </div>

        <div className="topbar-meta">
          <button
            type="button"
            className="wheel-chip"
            onClick={onToggleSpin}
            title="Toggle background Ferris-wheel spin"
          >
            <span>{spinning ? t("spinning") : t("paused")}</span>
            <span>&middot; {ferrisDivisions}x</span>
          </button>

          <span className={`status-badge ${badgeClass}`} title={`Database: ${health.database}`}>
            {health.loading ? "Checking API..." : `API: ${health.status}`}
          </span>

          {user ? (
            <>
              <span className="pill" data-testid="logged-in-user">
                @{user.username}
              </span>
              <button type="button" className="btn-secondary" onClick={onLogout}>
                {t("logout")}
              </button>
            </>
          ) : (
            <button type="button" className="btn-primary" onClick={onOpenAuth}>
              {t("signInRegister")}
            </button>
          )}
        </div>
      </div>

      <nav className="nav-tabs" aria-label="Workspace pages">
        <button
          type="button"
          className={`tab-btn ${activeTab === "studio" ? "active" : ""}`}
          onClick={() => onSelectTab("studio")}
        >
          {t("tabStudio")}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "summary" ? "active" : ""}`}
          onClick={() => onSelectTab("summary")}
        >
          {t("tabSummary")}{hasSummary ? " •" : ""}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "quiz" ? "active" : ""}`}
          onClick={() => onSelectTab("quiz")}
        >
          {t("tabQuiz")}{questionCount > 0 ? ` (${questionCount})` : ""}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "library" ? "active" : ""}`}
          onClick={() => onSelectTab("library")}
        >
          {t("tabLibrary")}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "templates" ? "active" : ""}`}
          onClick={() => onSelectTab("templates")}
        >
          {t("tabTemplates")}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "settings" ? "active" : ""}`}
          onClick={() => onSelectTab("settings")}
        >
          {t("tabSettings")}
        </button>
      </nav>
    </header>
  );
}
