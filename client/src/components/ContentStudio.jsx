import { useMemo, useState } from "react";
import { createTranslator } from "../i18n/translations.js";

const QUESTION_TYPE_OPTIONS = [
  { value: "mcq", label: "Multiple Choice Questions" },
  { value: "fill_in_the_blank", label: "Fill in the Blanks" },
  { value: "matching", label: "Matching" },
  { value: "true_false", label: "True / False" },
  { value: "short_answer", label: "Short Answer" },
  { value: "long_answer", label: "Long Answer" }
];

const AI_PROVIDER_OPTIONS = [
  { value: "auto", label: "Auto-detect from API Key", defaultModel: "Auto" },
  { value: "gemini", label: "Google Gemini (AIza...)", defaultModel: "gemini-2.5-flash" },
  { value: "openai", label: "OpenAI (sk-...)", defaultModel: "gpt-4o-mini" },
  { value: "anthropic", label: "Anthropic Claude (sk-ant-...)", defaultModel: "claude-3-5-haiku-latest" },
  { value: "groq", label: "Groq (gsk_...)", defaultModel: "llama-3.3-70b-versatile" },
  { value: "openrouter", label: "OpenRouter (sk-or-...)", defaultModel: "openai/gpt-4o-mini" },
  { value: "deepseek", label: "DeepSeek", defaultModel: "deepseek-chat" },
  { value: "mistral", label: "Mistral", defaultModel: "mistral-small-latest" },
  { value: "xai", label: "xAI Grok (xai-...)", defaultModel: "grok-3-mini" },
  { value: "custom", label: "Custom (OpenAI-Compatible URL)", defaultModel: "e.g. llama3.2" }
];

function detectKeyLabel(key) {
  const k = String(key || "").trim();
  if (!k) return "";
  if (k.startsWith("AIza")) return "Detected: Google Gemini";
  if (k.startsWith("sk-ant-")) return "Detected: Anthropic Claude";
  if (k.startsWith("gsk_")) return "Detected: Groq";
  if (k.startsWith("sk-or-")) return "Detected: OpenRouter";
  if (k.startsWith("xai-")) return "Detected: xAI Grok";
  if (k.startsWith("sk-")) return "Detected: OpenAI";
  return "Custom / Server-selected provider";
}

export default function ContentStudio({
  templates = [],
  language = "en",
  generating,
  onGenerate
}) {
  const t = createTranslator(language);
  const [inputType, setInputType] = useState("text");
  const [textContent, setTextContent] = useState("");
  const [urlContent, setUrlContent] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [questionTypes, setQuestionTypes] = useState(["mcq"]);
  const [includeSummary, setIncludeSummary] = useState(true);
  const [summaryLength, setSummaryLength] = useState("medium");
  const [difficulty, setDifficulty] = useState("medium");
  const [numQuestions, setNumQuestions] = useState(4);
  const [templateId, setTemplateId] = useState("");
  const [provider, setProvider] = useState("auto");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const [localError, setLocalError] = useState("");

  const activeProviderMeta = useMemo(
    () => AI_PROVIDER_OPTIONS.find((p) => p.value === provider) || AI_PROVIDER_OPTIONS[0],
    [provider]
  );

  const detectedHint = useMemo(() => detectKeyLabel(apiKey), [apiKey]);

  function toggleQuestionType(value) {
    setQuestionTypes((prev) =>
      prev.includes(value)
        ? prev.filter((item) => item !== value)
        : [...prev, value]
    );
  }

  function handleSubmit(event) {
    event.preventDefault();
    setLocalError("");

    if (questionTypes.length === 0) {
      setLocalError("Please select at least one question type.");
      return;
    }

    if (inputType === "text" && textContent.trim().length < 20) {
      setLocalError("Please enter at least 20 characters of study content.");
      return;
    }

    if (inputType === "url" && !urlContent.trim()) {
      setLocalError("Please enter a valid http/https URL.");
      return;
    }

    if (inputType === "document" && !selectedFile) {
      setLocalError("Please select a .txt or .pdf document.");
      return;
    }

    if (provider === "custom" && !customBaseUrl.trim()) {
      setLocalError("Please enter a Custom API Base URL (e.g. https://api.together.xyz/v1).");
      return;
    }

    onGenerate({
      inputType,
      content: inputType === "url" ? urlContent.trim() : textContent,
      file: selectedFile,
      questionTypes,
      includeSummary,
      summaryLength,
      difficulty,
      numQuestions: Number(numQuestions),
      templateId: templateId ? Number(templateId) : undefined,
      provider,
      apiKey: apiKey.trim(),
      model: model.trim(),
      customBaseUrl: customBaseUrl.trim()
    });
  }

  return (
    <section className="panel-card" aria-label="AI Content Studio">
      <h2>{t("studioHeading")}</h2>

      {localError && <div className="alert-banner error">{localError}</div>}

      <form onSubmit={handleSubmit}>
        <div className="form-field">
          <label htmlFor="input-type-select">{t("inputSource")}</label>
          <select
            id="input-type-select"
            value={inputType}
            onChange={(e) => {
              setInputType(e.target.value);
              setLocalError("");
            }}
          >
            <option value="text">{t("inputText")}</option>
            <option value="url">{t("inputUrl")}</option>
            <option value="document">{t("inputDocument")}</option>
          </select>
        </div>

        {inputType === "text" && (
          <div className="form-field">
            <label htmlFor="study-text-input">{t("studyContent")}</label>
            <textarea
              id="study-text-input"
              rows={5}
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder="Paste lecture notes, textbook excerpts, or a topic overview..."
            />
          </div>
        )}

        {inputType === "url" && (
          <div className="form-field">
            <label htmlFor="study-url-input">{t("articleUrl")}</label>
            <input
              id="study-url-input"
              type="url"
              value={urlContent}
              onChange={(e) => setUrlContent(e.target.value)}
              placeholder="https://example.com/article"
            />
          </div>
        )}

        {inputType === "document" && (
          <div className="form-field">
            <label htmlFor="study-file-input">{t("uploadDoc")}</label>
            <input
              id="study-file-input"
              type="file"
              accept=".txt,.pdf"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            />
            {selectedFile && (
              <p style={{ margin: "0.4rem 0 0", fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                Selected file: {selectedFile.name}
              </p>
            )}
          </div>
        )}

        <div className="form-field">
          <label>{t("questionTypes")}</label>
          <div className="checkbox-grid">
            {QUESTION_TYPE_OPTIONS.map((opt) => (
              <label key={opt.value} className="checkbox-item">
                <input
                  type="checkbox"
                  checked={questionTypes.includes(opt.value)}
                  onChange={() => toggleQuestionType(opt.value)}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="grid-2" style={{ alignItems: "end", marginBottom: "0.95rem" }}>
          <div className="form-field" style={{ marginBottom: 0 }}>
            <label className="checkbox-item">
              <input
                type="checkbox"
                checked={includeSummary}
                onChange={(e) => setIncludeSummary(e.target.checked)}
              />
              <span>{t("includeSummary")}</span>
            </label>
          </div>
          {includeSummary && (
            <div className="form-field" style={{ marginBottom: 0 }}>
              <label htmlFor="summary-length-select">{t("summaryLength")}</label>
              <select
                id="summary-length-select"
                value={summaryLength}
                onChange={(e) => setSummaryLength(e.target.value)}
              >
                <option value="short">{t("shortOpt")}</option>
                <option value="medium">{t("mediumOpt")}</option>
                <option value="detailed">{t("detailedOpt")}</option>
              </select>
            </div>
          )}
        </div>

        <div className="grid-3">
          <div className="form-field">
            <label htmlFor="difficulty-select">{t("difficulty")}</label>
            <select
              id="difficulty-select"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
            >
              <option value="easy">{t("easy")}</option>
              <option value="medium">{t("medium")}</option>
              <option value="hard">{t("hard")}</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="num-questions-input">{t("questionCount")}</label>
            <input
              id="num-questions-input"
              type="number"
              min={1}
              max={15}
              value={numQuestions}
              onChange={(e) => setNumQuestions(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="template-select">{t("promptTemplate")}</label>
            <select
              id="template-select"
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
            >
              <option value="">{t("defaultStyle")}</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.templateName} {tpl.isDefault ? "(Built-in)" : "(Custom)"}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid-3">
          <div className="form-field">
            <label htmlFor="ai-provider-select">{t("aiProvider")}</label>
            <select
              id="ai-provider-select"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            >
              {AI_PROVIDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="api-key-input">{t("optionalApiKey")}</label>
            <input
              id="api-key-input"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Paste Gemini, OpenAI, Claude, Groq, OpenRouter..."
            />
            {detectedHint && (
              <span
                className="pill"
                style={{ marginTop: "0.35rem" }}
                data-testid="detected-provider-hint"
              >
                {detectedHint}
              </span>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="ai-model-input">{t("optionalModel")}</label>
            <input
              id="ai-model-input"
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={`Default: ${activeProviderMeta.defaultModel}`}
            />
          </div>
        </div>

        {provider === "custom" && (
          <div className="form-field">
            <label htmlFor="custom-base-url-input">{t("customBaseUrl")}</label>
            <input
              id="custom-base-url-input"
              type="url"
              value={customBaseUrl}
              onChange={(e) => setCustomBaseUrl(e.target.value)}
              placeholder="https://api.together.xyz/v1 or http://localhost:11434/v1"
            />
          </div>
        )}

        <button type="submit" className="btn-primary" disabled={generating}>
          {generating ? t("generatingBtn") : t("generateBtn")}
        </button>
      </form>
    </section>
  );
}
