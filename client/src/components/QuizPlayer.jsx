import { useEffect, useMemo, useState } from "react";
import { createTranslator } from "../i18n/translations.js";
import {
  formatScoreValue,
  getFillBlankOptions,
  getShuffledMatchOptions,
  gradeQuestion
} from "../utils/quizGrading.js";

export default function QuizPlayer({
  questions = [],
  language = "en",
  source,
  provider,
  canSave,
  onSaveQuestion,
  onSaveAll,
  onEvaluateOpenAnswers,
  hasSummary = false,
  onGoToSummary,
  onGoToStudio
}) {
  const t = createTranslator(language);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [checking, setChecking] = useState(false);
  const [aiEvaluations, setAiEvaluations] = useState({});
  const [revealedOpenAnswers, setRevealedOpenAnswers] = useState({});

  useEffect(() => {
    setAnswers({});
    setSubmitted(false);
    setChecking(false);
    setAiEvaluations({});
    setRevealedOpenAnswers({});
  }, [questions]);

  const matchingOptionsByIdx = useMemo(() => {
    const map = {};
    questions.forEach((q, idx) => {
      if (q.type === "matching") {
        map[idx] = getShuffledMatchOptions(q.pairs);
      }
    });
    return map;
  }, [questions]);

  const blankOptionsByIdx = useMemo(() => {
    const map = {};
    questions.forEach((q, idx) => {
      if (q.type === "fill_in_the_blank") {
        map[idx] = getFillBlankOptions(q);
      }
    });
    return map;
  }, [questions]);

  if (!questions || questions.length === 0) {
    return (
      <section className="panel-card" aria-label="Generated Questions">
        <h2>{t("tabQuiz")}</h2>
        <p className="empty-state">{t("noQuestionsYet")}</p>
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

  const grades = submitted
    ? questions.map((q, idx) =>
        gradeQuestion(q, answers[idx], aiEvaluations[idx] || null)
      )
    : [];

  const totalEarned = submitted
    ? grades.reduce((sum, g) => sum + g.earned, 0)
    : 0;
  const totalMax = questions.length;

  async function handleCheckOrReset() {
    if (submitted) {
      setSubmitted(false);
      setAnswers({});
      setAiEvaluations({});
      setRevealedOpenAnswers({});
      return;
    }

    const openItems = questions
      .map((q, idx) => ({ q, idx }))
      .filter(
        ({ q }) => q.type === "short_answer" || q.type === "long_answer"
      )
      .map(({ q, idx }) => ({
        index: idx,
        type: q.type,
        questionText: q.questionText,
        sampleAnswer: q.sampleAnswer || "",
        userAnswer: String(answers[idx] || "")
      }));

    if (openItems.length > 0 && typeof onEvaluateOpenAnswers === "function") {
      setChecking(true);
      try {
        const evalMap = await onEvaluateOpenAnswers(openItems);
        setAiEvaluations(evalMap || {});
      } catch {
        setAiEvaluations({});
      } finally {
        setChecking(false);
      }
    }

    setSubmitted(true);
  }

  function renderActionButtons(position) {
    return (
      <div className="btn-row">
        <button
          type="button"
          className="btn-primary"
          disabled={checking}
          data-testid={`check-answers-${position}`}
          onClick={handleCheckOrReset}
        >
          {checking
            ? t("checking")
            : submitted
              ? t("resetQuiz")
              : t("checkAnswers")}
        </button>
        {canSave && (
          <button type="button" className="btn-secondary" onClick={onSaveAll}>
            {t("saveAllQuestions")}
          </button>
        )}
        {hasSummary && onGoToSummary && (
          <button type="button" className="btn-secondary" onClick={onGoToSummary}>
            {t("viewSummary")}
          </button>
        )}
      </div>
    );
  }

  return (
    <section className="panel-card" aria-label="Generated Questions">
      <div className="btn-row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <div>
          <h3 style={{ margin: 0 }}>{t("generatedQuestions")} ({questions.length})</h3>
          {source && (
            <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)", marginTop: "0.25rem" }}>
              Source: <strong>{source.title || source.inputType}</strong> &middot; Provider:{" "}
              <code>{provider || "local"}</code>
            </div>
          )}
        </div>

        {renderActionButtons("top")}
      </div>

      {submitted && (
        <div className="alert-banner success" data-testid="quiz-score">
          {t("quizScore")}: {formatScoreValue(totalEarned)} / {totalMax}
        </div>
      )}

      {questions.map((question, idx) => {
        const userAnswer = answers[idx];
        const grade = submitted ? grades[idx] : null;
        const isOpenRevealed = !!revealedOpenAnswers[idx];
        const blankChoices = blankOptionsByIdx[idx] || [];

        return (
          <article key={idx} className="question-card">
            <div className="question-meta">
              <div className="btn-row">
                <span className="pill">{question.type.replace(/_/g, " ")}</span>
                <span className="pill red">{question.difficulty}</span>
                {question.concept && <span className="pill">{question.concept}</span>}
                {grade && (
                  <span
                    className={`status-badge ${
                      grade.status === "correct"
                        ? "ok"
                        : grade.status === "partial"
                          ? "pending"
                          : "error"
                    }`}
                    data-testid={`question-grade-${idx}`}
                  >
                    {formatScoreValue(grade.earned)} / 1 pt
                  </span>
                )}
              </div>
              {canSave && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onSaveQuestion(question)}
                >
                  Save
                </button>
              )}
            </div>

            <p style={{ fontWeight: 600, marginTop: 0 }}>
              Q{idx + 1}. {question.questionText}
            </p>

            {question.type === "mcq" && Array.isArray(question.options) && (
              <div className="mcq-options">
                {question.options.map((opt, optIdx) => {
                  let cls = "mcq-option";
                  if (submitted) {
                    if (optIdx === question.correctIndex) cls += " correct";
                    else if (userAnswer === optIdx) cls += " wrong";
                  } else if (userAnswer === optIdx) {
                    cls += " selected";
                  }
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      className={cls}
                      disabled={submitted}
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [idx]: optIdx }))
                      }
                    >
                      <strong>{String.fromCharCode(65 + optIdx)}.</strong>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {question.type === "true_false" && (
              <div className="btn-row" style={{ marginBottom: "0.75rem" }}>
                {[true, false].map((val) => {
                  let cls = "btn-secondary";
                  if (submitted) {
                    if (val === question.answer) cls = "btn-primary";
                  } else if (userAnswer === val) {
                    cls = "btn-primary";
                  }
                  return (
                    <button
                      key={String(val)}
                      type="button"
                      className={cls}
                      disabled={submitted}
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [idx]: val }))
                      }
                    >
                      {val ? "True" : "False"}
                    </button>
                  );
                })}
              </div>
            )}

            {question.type === "fill_in_the_blank" && (
              <div style={{ marginBottom: "0.75rem" }}>
                {blankChoices.length > 1 ? (
                  <div className="mcq-options" role="group" aria-label={`Blank options for Q${idx + 1}`}>
                    {blankChoices.map((choice, cIdx) => {
                      const isCorrectChoice =
                        choice.toLowerCase() === String(question.answer || "").toLowerCase();
                      const isSelected = userAnswer === choice;
                      let cls = "mcq-option";
                      if (submitted) {
                        if (isCorrectChoice) cls += " correct";
                        else if (isSelected) cls += " wrong";
                      } else if (isSelected) {
                        cls += " selected";
                      }
                      return (
                        <button
                          key={cIdx}
                          type="button"
                          className={cls}
                          disabled={submitted}
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [idx]: choice }))
                          }
                        >
                          <strong>{String.fromCharCode(65 + cIdx)}.</strong>
                          <span>{choice}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="form-field" style={{ marginBottom: 0 }}>
                    <label htmlFor={`blank-input-${idx}`}>Your Answer</label>
                    <input
                      id={`blank-input-${idx}`}
                      type="text"
                      value={userAnswer || ""}
                      disabled={submitted}
                      placeholder="Type the missing word or phrase..."
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [idx]: e.target.value }))
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {question.type === "matching" && Array.isArray(question.pairs) && (
              <div className="matching-grid">
                {question.pairs.map((pair, pIdx) => {
                  const selectedMatch = userAnswer?.[pIdx] || "";
                  const pairCorrect = grade?.pairResults?.[pIdx];
                  return (
                    <div
                      key={pIdx}
                      className={`matching-row ${
                        grade
                          ? pairCorrect
                            ? "correct"
                            : "wrong"
                          : ""
                      }`}
                    >
                      <div className="matching-term">
                        <strong>{pair.term}</strong>
                      </div>
                      <div className="matching-select-wrap">
                        <select
                          aria-label={`Match for ${pair.term}`}
                          value={selectedMatch}
                          disabled={submitted}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setAnswers((prev) => ({
                              ...prev,
                              [idx]: {
                                ...(prev[idx] || {}),
                                [pIdx]: nextVal
                              }
                            }));
                          }}
                        >
                          <option value="">Select matching option...</option>
                          {(matchingOptionsByIdx[idx] || []).map((opt, oIdx) => (
                            <option key={oIdx} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                        {grade && !pairCorrect && (
                          <div className="matching-expected">
                            Expected: <strong>{pair.match}</strong>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {(question.type === "short_answer" ||
              question.type === "long_answer") && (
              <div className="form-field" style={{ marginBottom: "0.65rem" }}>
                <label htmlFor={`open-input-${idx}`}>
                  {question.type === "short_answer"
                    ? "Your Short Answer"
                    : "Your Detailed Answer"}
                </label>
                <textarea
                  id={`open-input-${idx}`}
                  rows={question.type === "long_answer" ? 4 : 2}
                  value={userAnswer || ""}
                  disabled={submitted}
                  placeholder={
                    question.type === "long_answer"
                      ? "Write a detailed response covering key concepts..."
                      : "Write a concise 1-2 sentence answer..."
                  }
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [idx]: e.target.value }))
                  }
                />
              </div>
            )}

            {grade && grade.feedback && (
              <div
                className={`alert-banner ${
                  grade.status === "correct"
                    ? "success"
                    : grade.status === "partial"
                      ? ""
                      : "error"
                }`}
                style={{
                  marginBottom: "0.55rem",
                  ...(grade.status === "partial"
                    ? { background: "var(--warn-bg)", color: "var(--warn-fg)" }
                    : {})
                }}
              >
                <div>
                  {grade.gradedByAi && <strong>[AI Rubric] </strong>}
                  {grade.feedback}
                </div>
                {Array.isArray(grade.matchedConcepts) && grade.matchedConcepts.length > 0 && (
                  <div style={{ fontSize: "0.83rem", marginTop: "0.25rem" }}>
                    Matched concepts: {grade.matchedConcepts.join(", ")}
                  </div>
                )}
              </div>
            )}

            {(question.type === "fill_in_the_blank" ||
              question.type === "short_answer" ||
              question.type === "long_answer" ||
              question.type === "matching") && (
              <div style={{ marginTop: "0.5rem" }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() =>
                    setRevealedOpenAnswers((prev) => ({
                      ...prev,
                      [idx]: !prev[idx]
                    }))
                  }
                >
                  {isOpenRevealed ? t("hideAnswer") : t("revealAnswer")}
                </button>
                {(isOpenRevealed || submitted) && (
                  <div
                    style={{
                      marginTop: "0.55rem",
                      padding: "0.65rem",
                      background: "var(--surface-muted)",
                      borderRadius: "var(--radius-md)"
                    }}
                  >
                    {question.answer !== undefined && (
                      <p style={{ margin: "0 0 0.35rem" }}>
                        <strong>Answer:</strong> {String(question.answer)}
                      </p>
                    )}
                    {question.sampleAnswer && (
                      <p style={{ margin: "0 0 0.35rem" }}>
                        <strong>Sample Answer:</strong> {question.sampleAnswer}
                      </p>
                    )}
                    {question.type === "matching" &&
                      Array.isArray(question.pairs) && (
                        <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
                          {question.pairs.map((pair, pIdx) => (
                            <li key={pIdx}>
                              <strong>{pair.term}</strong> &rarr; {pair.match}
                            </li>
                          ))}
                        </ul>
                      )}
                  </div>
                )}
              </div>
            )}

            {(submitted || isOpenRevealed) && question.explanation && (
              <p
                style={{
                  margin: "0.65rem 0 0",
                  fontSize: "0.88rem",
                  color: "var(--text-secondary)"
                }}
              >
                <strong>Explanation:</strong> {question.explanation}
              </p>
            )}
          </article>
        );
      })}

      <div
        className="btn-row"
        style={{
          justifyContent: "space-between",
          alignItems: "center",
          marginTop: "1rem",
          paddingTop: "1rem",
          borderTop: "1px solid var(--border-color)"
        }}
      >
        {submitted ? (
          <strong data-testid="quiz-score-bottom">
            {t("scoreLabel")}: {formatScoreValue(totalEarned)} / {totalMax}
          </strong>
        ) : (
          <span style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
            {t("bottomPrompt")}
          </span>
        )}
        {renderActionButtons("bottom")}
      </div>
    </section>
  );
}
