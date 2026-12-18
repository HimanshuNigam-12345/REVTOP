import { useEffect, useState } from "react";
import { api, getStoredToken, setStoredToken } from "../api/client.js";
import AuthPanel from "./AuthPanel.jsx";
import FerrisWheelBackdrop from "./FerrisWheelBackdrop.jsx";
import RevtopWordmark from "./RevtopWordmark.jsx";
import ScrollToTopButton from "./ScrollToTopButton.jsx";
import { createTranslator } from "../i18n/translations.js";

const LOCAL_PREF_KEY = "revtop_visual_prefs";

function loadVisualPreferences() {
  try {
    const stored = JSON.parse(localStorage.getItem(LOCAL_PREF_KEY) || "{}");
    const language = stored.language || "en";
    return {
      theme: stored.theme || "classic",
      language,
      responseLanguage: stored.responseLanguage || language,
      ferrisDivisions: Math.min(Math.max(Number(stored.ferrisDivisions) || 2, 2), 8)
    };
  } catch {
    return {
      theme: "classic",
      language: "en",
      responseLanguage: "en",
      ferrisDivisions: 2
    };
  }
}

export default function LandingPage() {
  const [preferences, setPreferences] = useState(loadVisualPreferences);
  const [showAuth, setShowAuth] = useState(false);
  const [user, setUser] = useState(null);
  const [authError, setAuthError] = useState("");
  const t = createTranslator(preferences.language);

  useEffect(() => {
    document.body.setAttribute("data-theme", preferences.theme);
    document.documentElement.lang = preferences.language;
  }, [preferences]);

  useEffect(() => {
    if (!getStoredToken()) return undefined;

    let active = true;
    api
      .getMe()
      .then((data) => {
        if (active) setUser(data.user || null);
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401) {
          setStoredToken("");
        } else {
          setAuthError(error.message);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!showAuth) return undefined;

    function handleEscape(event) {
      if (event.key === "Escape") setShowAuth(false);
    }

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [showAuth]);

  function handleLanguageChange(event) {
    const language = event.target.value;
    setPreferences((current) => {
      const next = { ...current, language };
      try {
        localStorage.setItem(LOCAL_PREF_KEY, JSON.stringify(next));
      } catch {
        // Keep the landing page usable if browser storage is unavailable.
      }
      return next;
    });
  }

  function handleAuthSuccess(data) {
    setStoredToken(data.token);
    setUser(data.user);
    setAuthError("");
    setShowAuth(false);
  }

  function handleLogout() {
    setStoredToken("");
    setUser(null);
  }

  return (
    <>
      <FerrisWheelBackdrop
        theme={preferences.theme}
        divisions={preferences.ferrisDivisions}
        spinning
      />
      <div className="landing-page">
        <header className="landing-header">
          <a className="landing-brand" href="/" aria-label="REVTOP home">
            <RevtopWordmark />
          </a>

          <nav className="landing-nav" aria-label="Main navigation">
            <a href="#features">{t("landingNavFeatures")}</a>
            <a href="#how-it-works">{t("landingNavHowItWorks")}</a>
          </nav>

          <div className="landing-header-actions">
            <label className="sr-only" htmlFor="landing-language">
              {t("websiteLanguage")}
            </label>
            <select
              id="landing-language"
              className="landing-language"
              value={preferences.language}
              onChange={handleLanguageChange}
            >
              <option value="en">EN</option>
              <option value="es">ES</option>
              <option value="fr">FR</option>
              <option value="hi">HI</option>
            </select>
            {user ? (
              <>
                <span className="pill landing-user-pill">@{user.username}</span>
                <button
                  type="button"
                  className="landing-sign-in"
                  onClick={handleLogout}
                >
                  {t("logout")}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="landing-sign-in"
                onClick={() => setShowAuth(true)}
              >
                {t("landingSignIn")}
              </button>
            )}
            <a className="btn-primary landing-header-cta" href="/app">
              {t("landingOpenApp")}
            </a>
          </div>
        </header>

        {authError && (
          <p className="landing-auth-error" role="alert">
            {authError}
          </p>
        )}

        <main>
          <section className="landing-hero" aria-labelledby="landing-title">
            <div className="landing-hero-copy">
              <p className="landing-eyebrow">{t("homeIntroEyebrow")}</p>
              <h1 id="landing-title">{t("homeIntroTitle")}</h1>
              <p className="landing-description">
                {t("homeIntroDescription")}
              </p>
              <div className="landing-hero-actions">
                <a className="btn-primary landing-primary-cta" href="/app">
                  {t("homeIntroCta")}
                  <span aria-hidden="true">&rarr;</span>
                </a>
                <a className="landing-secondary-cta" href="#how-it-works">
                  {t("landingSeeHow")}
                </a>
              </div>
              <div className="landing-proof-points">
                <span>{t("landingProofNotes")}</span>
                <span>{t("landingProofFormats")}</span>
                <span>{t("landingProofPractice")}</span>
              </div>
            </div>

            <div
              className="landing-visual"
              role="img"
              aria-label={t("landingPreviewAccessible")}
            >
              <div className="landing-orbit landing-orbit-outer" />
              <div className="landing-orbit landing-orbit-inner" />
              <div className="landing-preview-glow" />
              <div className="landing-summary-preview">
                <div className="landing-preview-topline">
                  <span>{t("landingPreviewLabel")}</span>
                  <span className="landing-preview-status">
                    {t("landingPreviewReady")}
                  </span>
                </div>
                <h2>{t("landingPreviewTopic")}</h2>
                <p>{t("landingPreviewSummary")}</p>
                <div className="landing-preview-progress">
                  <span />
                </div>
                <div className="landing-preview-points">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
              <div className="landing-question-preview">
                <p className="landing-question-kicker">
                  {t("landingPreviewQuestionLabel")}
                </p>
                <h3>{t("landingPreviewQuestion")}</h3>
                <div className="landing-answer-correct">
                  <span className="landing-answer-check" aria-hidden="true">✓</span>
                  <span>{t("landingPreviewAnswer")}</span>
                  <span>{t("landingPreviewCorrect")}</span>
                </div>
                <div className="landing-answer-muted">
                  <span aria-hidden="true">B</span>
                  <span>{t("landingPreviewAlternative")}</span>
                </div>
              </div>
              <div className="landing-score-chip">
                <span aria-hidden="true">✦</span>
                {t("landingPreviewScore")}
              </div>
            </div>
          </section>

          <section className="landing-features" id="features">
            <div className="landing-section-heading">
              <p className="landing-eyebrow">{t("landingFeaturesEyebrow")}</p>
              <h2>{t("landingFeaturesHeading")}</h2>
            </div>
            <div className="landing-feature-grid">
              <article className="landing-feature-card">
                <span className="landing-feature-number">01</span>
                <h3>{t("homeFeatureInput")}</h3>
                <p>{t("homeFeatureInputDescription")}</p>
              </article>
              <article className="landing-feature-card">
                <span className="landing-feature-number">02</span>
                <h3>{t("homeFeaturePractice")}</h3>
                <p>{t("homeFeaturePracticeDescription")}</p>
              </article>
              <article className="landing-feature-card">
                <span className="landing-feature-number">03</span>
                <h3>{t("homeFeatureReview")}</h3>
                <p>{t("homeFeatureReviewDescription")}</p>
              </article>
            </div>
          </section>

          <section className="landing-process" id="how-it-works">
            <div>
              <p className="landing-eyebrow">{t("landingProcessEyebrow")}</p>
              <h2>{t("landingProcessHeading")}</h2>
            </div>
            <div className="landing-process-steps">
              <p><span>1</span>{t("landingStepOne")}</p>
              <p><span>2</span>{t("landingStepTwo")}</p>
              <p><span>3</span>{t("landingStepThree")}</p>
            </div>
          </section>

          <section className="landing-final-cta">
            <div>
              <p className="landing-eyebrow">{t("homeIntroEyebrow")}</p>
              <h2>{t("landingFinalHeading")}</h2>
            </div>
            <a className="btn-primary landing-primary-cta" href="/app">
              {t("homeIntroCta")}
              <span aria-hidden="true">&rarr;</span>
            </a>
          </section>
        </main>

        {showAuth && (
          <div
            className="landing-auth-overlay"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setShowAuth(false);
            }}
          >
            <div
              className="landing-auth-dialog"
              role="dialog"
              aria-modal="true"
              aria-label={t("loginTitle")}
            >
              <AuthPanel
                language={preferences.language}
                onAuthSuccess={handleAuthSuccess}
                onCancel={() => setShowAuth(false)}
              />
            </div>
          </div>
        )}

        <footer className="landing-footer">
          <a href="/" aria-label="REVTOP home">
            <RevtopWordmark />
          </a>
          <span>{t("landingFooter")}</span>
        </footer>
      </div>
      <ScrollToTopButton />
    </>
  );
}
