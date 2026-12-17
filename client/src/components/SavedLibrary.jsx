import { useState } from "react";
import { createTranslator } from "../i18n/translations.js";

export default function SavedLibrary({
  user,
  language = "en",
  items = [],
  concepts = [],
  sources = [],
  loading,
  filters,
  onFilterChange,
  onRefresh,
  onDelete,
  onRequestAuth
}) {
  const t = createTranslator(language);
  const [manualText, setManualText] = useState("");
  const [manualConcept, setManualConcept] = useState("");
  const [addingManual, setAddingManual] = useState(false);

  if (!user) {
    return (
      <section className="panel-card">
        <h2>Saved Study Library</h2>
        <p className="empty-state">
          Sign in to save generated MCQs and summaries, search your library, and track your study items.
        </p>
        <div style={{ textAlign: "center" }}>
          <button type="button" className="btn-primary" onClick={onRequestAuth}>
            Sign In to Access Library
          </button>
        </div>
      </section>
    );
  }

  const hasActiveFilters = Boolean(
    filters.q ||
      filters.concept ||
      filters.source ||
      filters.inputType ||
      filters.type ||
      filters.difficulty
  );

  function clearAllFilters() {
    onFilterChange({
      q: "",
      type: "",
      difficulty: "",
      concept: "",
      source: "",
      inputType: ""
    });
  }

  async function handleAddNote(event) {
    event.preventDefault();
    if (manualText.trim().length < 3) return;
    setAddingManual(true);
    try {
      await onRefresh({
        addManualNote: manualText.trim(),
        manualConcept: manualConcept.trim()
      });
      setManualText("");
      setManualConcept("");
    } finally {
      setAddingManual(false);
    }
  }

  return (
    <section className="panel-card" aria-label="Saved Study Library">
      <div className="btn-row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <h2 style={{ margin: 0 }}>{t("libraryTitle")} ({items.length})</h2>
        <div className="btn-row">
          {hasActiveFilters && (
            <button type="button" className="btn-secondary" onClick={clearAllFilters}>
              {t("clearFilters")}
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={() => onRefresh()}>
            {t("refresh")}
          </button>
        </div>
      </div>

      <div className="grid-3" style={{ marginBottom: "1rem" }}>
        <div className="form-field" style={{ marginBottom: 0 }}>
          <label htmlFor="lib-search">{t("searchKeyword")}</label>
          <input
            id="lib-search"
            type="text"
            value={filters.q}
            onChange={(e) => onFilterChange({ ...filters, q: e.target.value })}
            placeholder="Search text, concept, or source..."
          />
        </div>
        <div className="form-field" style={{ marginBottom: 0 }}>
          <label htmlFor="lib-concept">{t("filterConcept")}</label>
          <select
            id="lib-concept"
            value={filters.concept || ""}
            onChange={(e) =>
              onFilterChange({ ...filters, concept: e.target.value })
            }
          >
            <option value="">{t("allConcepts")}</option>
            {concepts.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field" style={{ marginBottom: 0 }}>
          <label htmlFor="lib-source">{t("filterSource")}</label>
          <select
            id="lib-source"
            value={filters.source || ""}
            onChange={(e) =>
              onFilterChange({ ...filters, source: e.target.value })
            }
          >
            <option value="">{t("allSources")}</option>
            {sources.map((src) => (
              <option key={src.title} value={src.title}>
                [{src.inputType}] {src.title}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field" style={{ marginBottom: 0 }}>
          <label htmlFor="lib-input-type">{t("filterInputType")}</label>
          <select
            id="lib-input-type"
            value={filters.inputType || ""}
            onChange={(e) =>
              onFilterChange({ ...filters, inputType: e.target.value })
            }
          >
            <option value="">{t("allInputTypes")}</option>
            <option value="text">{t("inputText")}</option>
            <option value="url">{t("inputUrl")}</option>
            <option value="document">{t("inputDocument")}</option>
          </select>
        </div>
        <div className="form-field" style={{ marginBottom: 0 }}>
          <label htmlFor="lib-type">{t("filterType")}</label>
          <select
            id="lib-type"
            value={filters.type}
            onChange={(e) => onFilterChange({ ...filters, type: e.target.value })}
          >
            <option value="">{t("allTypes")}</option>
            <option value="mcq">MCQ</option>
            <option value="summary">Summary</option>
            <option value="fill_in_the_blank">Fill in the Blank</option>
            <option value="true_false">True / False</option>
            <option value="matching">Matching</option>
            <option value="short_answer">Short Answer</option>
            <option value="long_answer">Long Answer</option>
          </select>
        </div>
        <div className="form-field" style={{ marginBottom: 0 }}>
          <label htmlFor="lib-diff">{t("filterDifficulty")}</label>
          <select
            id="lib-diff"
            value={filters.difficulty}
            onChange={(e) =>
              onFilterChange({ ...filters, difficulty: e.target.value })
            }
          >
            <option value="">{t("allDifficulties")}</option>
            <option value="easy">{t("easy")}</option>
            <option value="medium">{t("medium")}</option>
            <option value="hard">{t("hard")}</option>
          </select>
        </div>
      </div>

      <form onSubmit={handleAddNote} className="btn-row" style={{ marginBottom: "1rem" }}>
        <input
          type="text"
          value={manualText}
          onChange={(e) => setManualText(e.target.value)}
          placeholder="Quick-add a custom revision question..."
          style={{ flex: "2 1 220px" }}
        />
        <input
          type="text"
          value={manualConcept}
          onChange={(e) => setManualConcept(e.target.value)}
          placeholder="Concept tag (optional)"
          style={{ flex: "1 1 140px" }}
        />
        <button type="submit" className="btn-secondary" disabled={addingManual}>
          {addingManual ? t("saving") : t("addQuestion")}
        </button>
      </form>

      {loading ? (
        <p className="empty-state">Loading saved library...</p>
      ) : items.length === 0 ? (
        <p className="empty-state">
          No saved items match your filters yet. Generate questions or summaries and click Save.
        </p>
      ) : (
        items.map((item) => (
          <article key={item.id} className="question-card">
            <div className="question-meta">
              <div className="btn-row">
                <span className="pill">{item.questionType.replace(/_/g, " ")}</span>
                <span className="pill red">{item.difficulty}</span>
                {item.concept && (
                  <button
                    type="button"
                    className="pill"
                    style={{ border: "none", cursor: "pointer" }}
                    title="Filter by this concept"
                    data-testid="saved-item-concept"
                    onClick={() =>
                      onFilterChange({ ...filters, concept: item.concept })
                    }
                  >
                    Concept: {item.concept}
                  </button>
                )}
                {item.sourceTitle && (
                  <button
                    type="button"
                    className="pill"
                    style={{ border: "none", cursor: "pointer" }}
                    title="Filter by this source"
                    data-testid="saved-item-source"
                    onClick={() =>
                      onFilterChange({ ...filters, source: item.sourceTitle })
                    }
                  >
                    {item.inputType}: {item.sourceTitle}
                  </button>
                )}
              </div>
              <button
                type="button"
                className="btn-danger"
                onClick={() => onDelete(item.id)}
              >
                Delete
              </button>
            </div>

            <p style={{ fontWeight: 600, margin: "0 0 0.4rem" }}>{item.questionText}</p>

            {item.questionType === "mcq" && Array.isArray(item.payload?.options) && (
              <ul style={{ margin: "0.35rem 0", paddingLeft: "1.25rem" }}>
                {item.payload.options.map((opt, idx) => (
                  <li
                    key={idx}
                    style={{
                      fontWeight: idx === item.payload.correctIndex ? 700 : 400
                    }}
                  >
                    {opt}
                    {idx === item.payload.correctIndex ? " (Correct)" : ""}
                  </li>
                ))}
              </ul>
            )}

            {item.questionType === "summary" && Array.isArray(item.payload?.keyPoints) && (
              <ul style={{ margin: "0.35rem 0", paddingLeft: "1.25rem" }}>
                {item.payload.keyPoints.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            )}

            {item.payload?.explanation && (
              <p style={{ margin: "0.4rem 0 0", fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                {item.payload.explanation}
              </p>
            )}
          </article>
        ))
      )}
    </section>
  );
}
