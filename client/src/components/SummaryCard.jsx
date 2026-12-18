import { useState } from "react";
import { createTranslator } from "../i18n/translations.js";

const LENGTH_OPTIONS = [
  { value: "short", key: "shortBtn" },
  { value: "medium", key: "mediumBtn" },
  { value: "detailed", key: "detailedBtn" }
];

export default function SummaryCard({
  summary,
  language = "en",
  summaryLength = "medium",
  canChangeLength = false,
  changingLength = false,
  onChangeLength,
  canSave,
  onSaveSummary,
  hasQuestions = false,
  onGoToStudio,
  onGoToQuiz
}) {
  const t = createTranslator(language);
  const [copied, setCopied] = useState(false);

  if (!summary) {
    return (
      <section className="panel-card" aria-label="AI Summary">
        <h2>{t("tabSummary")}</h2>
        <p className="empty-state">{t("noSummaryYet")}</p>
        {onGoToStudio && (
          <div style={{ textAlign: "center" }}>
            <button type="button" className="btn-primary" onClick={onGoToStudio}>
              {t("goToStudio")}
            </button>
          </div>
        )}
      </section>
    );
  }

  async function handleCopy() {
    const formatted = `${summary.overview}\n\nKey Points:\n${summary.keyPoints
      .map((pt) => `- ${pt}`)
      .join("\n")}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be unavailable in headless tests
    }
  }

  return (
    <section className="panel-card" aria-label="AI Summary">
      <div className="btn-row" style={{ justifyContent: "space-between", marginBottom: "0.9rem" }}>
        <div className="btn-row">
          <h2 style={{ margin: 0 }}>{t("tabSummary")}</h2>
          <span className="pill">{summaryLength}</span>
          {summary.concept && (
            <span className="pill red summary-concept" title={summary.concept}>
              {summary.concept}
            </span>
          )}
        </div>
        <div className="btn-row">
          {canChangeLength && onChangeLength && (
            <div className="btn-row" role="group" aria-label="Summary length">
              {LENGTH_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={changingLength}
                  className={
                    summaryLength === opt.value ? "btn-primary" : "btn-secondary"
                  }
                  style={{ padding: "0.4rem 0.75rem", fontSize: "0.84rem" }}
                  onClick={() => onChangeLength(opt.value)}
                >
                  {t(opt.key)}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="btn-secondary" onClick={handleCopy}>
            {copied ? t("copiedSummary") : t("copySummary")}
          </button>
          {canSave && (
            <button type="button" className="btn-primary" onClick={() => onSaveSummary(summary)}>
              {t("saveSummary")}
            </button>
          )}
        </div>
      </div>

      {changingLength ? (
        <p style={{ color: "var(--text-secondary)", margin: 0 }}>
          {t("generatingBtn")}
        </p>
      ) : (
        <>
          <p style={{ lineHeight: 1.6, marginTop: 0 }}>{summary.overview}</p>
          {Array.isArray(summary.keyPoints) && summary.keyPoints.length > 0 && (
            <ul style={{ marginBottom: 0, paddingLeft: "1.25rem", lineHeight: 1.6 }}>
              {summary.keyPoints.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          )}
        </>
      )}

      {(onGoToStudio || (hasQuestions && onGoToQuiz)) && (
        <div
          className="btn-row"
          style={{
            justifyContent: "space-between",
            marginTop: "1.25rem",
            paddingTop: "1rem",
            borderTop: "1px solid var(--border-color)"
          }}
        >
          {onGoToStudio ? (
            <button type="button" className="btn-secondary" onClick={onGoToStudio}>
              &larr; {t("backToStudio")}
            </button>
          ) : (
            <span />
          )}
          {hasQuestions && onGoToQuiz && (
            <button type="button" className="btn-primary" onClick={onGoToQuiz}>
              {t("startQuiz")} &rarr;
            </button>
          )}
        </div>
      )}
    </section>
  );
}
