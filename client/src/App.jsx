import { useCallback, useEffect, useState } from "react";
import { api, getStoredToken, setStoredToken } from "./api/client.js";
import FerrisWheelBackdrop from "./components/FerrisWheelBackdrop.jsx";
import Navbar from "./components/Navbar.jsx";
import AuthPanel from "./components/AuthPanel.jsx";
import ContentStudio from "./components/ContentStudio.jsx";
import SummaryCard from "./components/SummaryCard.jsx";
import QuizPlayer from "./components/QuizPlayer.jsx";
import SavedLibrary from "./components/SavedLibrary.jsx";
import TemplateManager from "./components/TemplateManager.jsx";
import PreferencesPanel from "./components/PreferencesPanel.jsx";

const LOCAL_PREF_KEY = "revtop_visual_prefs";

function loadInitialVisualPrefs() {
  try {
    const raw = localStorage.getItem(LOCAL_PREF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        theme: parsed.theme || "classic",
        language: parsed.language || "en",
        responseLanguage: parsed.responseLanguage || parsed.language || "en",
        ferrisDivisions: Math.min(Math.max(Number(parsed.ferrisDivisions) || 2, 2), 8)
      };
    }
  } catch {
    // ignore storage failures
  }
  return {
    theme: "classic",
    language: "en",
    responseLanguage: "en",
    ferrisDivisions: 2
  };
}

export default function App() {
  const [health, setHealth] = useState({
    loading: true,
    status: "checking",
    database: "unknown"
  });
  const [user, setUser] = useState(null);
  const [preferences, setPreferences] = useState(loadInitialVisualPrefs);
  const [spinning, setSpinning] = useState(true);
  const [showAuth, setShowAuth] = useState(false);
  const [activeTab, setActiveTab] = useState("studio");
  const [banner, setBanner] = useState(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [changingSummaryLength, setChangingSummaryLength] = useState(false);
  const [lastAiConfig, setLastAiConfig] = useState({
    apiKey: "",
    provider: "auto",
    model: "",
    customBaseUrl: ""
  });
  const [generatedResult, setGeneratedResult] = useState(null);

  const [savedItems, setSavedItems] = useState([]);
  const [savedConcepts, setSavedConcepts] = useState([]);
  const [savedSources, setSavedSources] = useState([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [libraryFilters, setLibraryFilters] = useState({
    q: "",
    type: "",
    difficulty: "",
    concept: "",
    source: "",
    inputType: ""
  });

  const [templates, setTemplates] = useState([]);
  const [analytics, setAnalytics] = useState(null);

  useEffect(() => {
    function updateScrollTopVisibility() {
      setShowScrollTop(window.scrollY > 400);
    }

    updateScrollTopVisibility();
    window.addEventListener("scroll", updateScrollTopVisibility, { passive: true });
    return () => window.removeEventListener("scroll", updateScrollTopVisibility);
  }, []);

  useEffect(() => {
    document.body.setAttribute("data-theme", preferences.theme || "classic");
    document.documentElement.lang = preferences.language || "en";
    try {
      localStorage.setItem(LOCAL_PREF_KEY, JSON.stringify(preferences));
    } catch {
      // ignore storage failures
    }
  }, [preferences]);

  const showNotice = useCallback((type, text) => {
    setBanner({ type, text });
  }, []);

  const loadUserWorkspace = useCallback(async () => {
    try {
      const [tplRes, analyticsRes] = await Promise.all([
        api.listTemplates(),
        api.getAnalytics()
      ]);
      setTemplates(tplRes.templates || []);
      setAnalytics(analyticsRes.analytics || null);
    } catch {
      // Non-fatal background refresh
    }
  }, []);

  const loadLibrary = useCallback(
    async (opts = {}) => {
      if (!user) return;
      setLoadingLibrary(true);
      try {
        if (opts.addManualNote) {
          await api.saveQuestions({
            questionType: "short_answer",
            difficulty: "medium",
            inputType: "text",
            sourceTitle: "Manual Note",
            concept: opts.manualConcept || null,
            questionText: opts.addManualNote
          });
          showNotice("success", "Question added to your library.");
        }
        const res = await api.listQuestions(libraryFilters);
        setSavedItems(res.items || []);
        setSavedConcepts(res.concepts || []);
        setSavedSources(res.sources || []);
      } catch (err) {
        showNotice("error", err.message);
      } finally {
        setLoadingLibrary(false);
      }
    },
    [user, libraryFilters, showNotice]
  );

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const healthData = await api.getHealth();
        if (active) {
          setHealth({
            loading: false,
            status: healthData.status || "ok",
            database: healthData.database || "connected"
          });
        }
      } catch {
        if (active) {
          setHealth({
            loading: false,
            status: "unreachable",
            database: "disconnected"
          });
        }
      }

      const token = getStoredToken();
      if (token) {
        try {
          const me = await api.getMe();
          if (active && me.user) {
            setUser(me.user);
            if (me.preferences) {
              setPreferences((prev) => ({ ...prev, ...me.preferences }));
            }
          }
        } catch {
          setStoredToken("");
        }
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user) {
      loadUserWorkspace();
    } else {
      setTemplates([]);
      setSavedItems([]);
      setAnalytics(null);
    }
  }, [user, loadUserWorkspace]);

  useEffect(() => {
    if (user && activeTab === "library") {
      loadLibrary();
    }
  }, [user, activeTab, loadLibrary]);

  function handleAuthSuccess(data) {
    setStoredToken(data.token);
    setUser(data.user);
    setShowAuth(false);
    showNotice("success", data.message || `Welcome, ${data.user.username}!`);
    api
      .getPreferences()
      .then((res) => {
        if (res.preferences) {
          setPreferences((prev) => ({ ...prev, ...res.preferences }));
        }
      })
      .catch(() => {});
  }

  function handleLogout() {
    setStoredToken("");
    setUser(null);
    setPreferences({
      theme: "classic",
      language: "en",
      responseLanguage: "en",
      ferrisDivisions: 2
    });
    setActiveTab("studio");
    showNotice("success", "You have logged out.");
  }

  async function handleGenerate(payload) {
    setGenerating(true);
    setBanner(null);
    setLastAiConfig({
      apiKey: payload.apiKey || "",
      provider: payload.provider || "auto",
      model: payload.model || "",
      customBaseUrl: payload.customBaseUrl || ""
    });
    try {
      const result = await api.generate({
        ...payload,
        language: preferences.responseLanguage || preferences.language || "en"
      });
      const summaryConcept = result.summary?.concept;
      const stableConcept =
        summaryConcept?.endsWith("…") && result.source?.title
          ? result.source.title
          : summaryConcept;
      const normalizedResult =
        result.summary && stableConcept !== summaryConcept
          ? {
              ...result,
              summary: { ...result.summary, concept: stableConcept }
            }
          : result;
      setGeneratedResult(normalizedResult);
      setActiveTab(normalizedResult.summary ? "summary" : "quiz");
      if (user) {
        api
          .getAnalytics()
          .then((res) => setAnalytics(res.analytics))
          .catch(() => {});
      }
    } catch (err) {
      showNotice("error", err.message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleChangeSummaryLength(nextLength) {
    const sourceText = generatedResult?.source?.extractedText;
    if (!sourceText || nextLength === generatedResult?.summaryLength) return;
    setChangingSummaryLength(true);
    try {
      const res = await api.regenerateSummary({
        content: sourceText,
        summaryLength: nextLength,
        language: preferences.responseLanguage || preferences.language || "en",
        apiKey: lastAiConfig.apiKey,
        provider: lastAiConfig.provider,
        model: lastAiConfig.model,
        customBaseUrl: lastAiConfig.customBaseUrl
      });
      setGeneratedResult((prev) =>
        prev
          ? {
              ...prev,
              summary: res.summary
                ? {
                    ...res.summary,
                    concept: prev.summary?.concept ?? res.summary.concept
                  }
                : res.summary,
              summaryLength: res.summaryLength || nextLength
            }
          : prev
      );
    } catch (err) {
      showNotice("error", err.message);
    } finally {
      setChangingSummaryLength(false);
    }
  }

  async function handleEvaluateOpenAnswers(openItems) {
    try {
      const res = await api.evaluateAnswers({
        items: openItems,
        language: preferences.responseLanguage || preferences.language || "en",
        apiKey: lastAiConfig.apiKey,
        provider: lastAiConfig.provider,
        model: lastAiConfig.model,
        customBaseUrl: lastAiConfig.customBaseUrl
      });
      if (!Array.isArray(res.evaluations)) return null;
      const map = {};
      for (const item of res.evaluations) {
        map[item.index] = item;
      }
      return map;
    } catch {
      return null;
    }
  }

  async function handleSaveQuestion(question) {
    if (!user) {
      setShowAuth(true);
      return;
    }
    try {
      await api.saveQuestions({
        questionType: question.type,
        difficulty: question.difficulty,
        inputType: generatedResult?.source?.inputType || "text",
        sourceTitle: generatedResult?.source?.title || null,
        concept:
          question.concept ||
          generatedResult?.summary?.concept ||
          generatedResult?.source?.title ||
          null,
        questionText: question.questionText,
        payload: question
      });
      showNotice("success", "Question saved to your study library.");
      loadUserWorkspace();
    } catch (err) {
      showNotice("error", err.message);
    }
  }

  async function handleSaveAllQuestions() {
    if (!user || !generatedResult?.questions?.length) return;
    try {
      const items = generatedResult.questions.map((q) => ({
        questionType: q.type,
        difficulty: q.difficulty,
        inputType: generatedResult.source?.inputType || "text",
        sourceTitle: generatedResult?.source?.title || null,
        concept:
          q.concept ||
          generatedResult?.summary?.concept ||
          generatedResult?.source?.title ||
          null,
        questionText: q.questionText,
        payload: q
      }));
      const res = await api.saveQuestions({ items });
      showNotice("success", res.message || "All questions saved.");
      loadUserWorkspace();
    } catch (err) {
      showNotice("error", err.message);
    }
  }

  async function handleSaveSummary(summary) {
    if (!user || !summary) return;
    try {
      await api.saveQuestions({
        questionType: "summary",
        difficulty: "medium",
        inputType: generatedResult?.source?.inputType || "text",
        sourceTitle: generatedResult?.source?.title || "Topic Summary",
        concept:
          summary.concept ||
          generatedResult?.source?.title ||
          "Topic Summary",
        questionText: summary.overview,
        payload: summary
      });
      showNotice("success", "Summary saved to your study library.");
      loadUserWorkspace();
    } catch (err) {
      showNotice("error", err.message);
    }
  }

  async function handleDeleteSaved(id) {
    try {
      await api.deleteQuestion(id);
      setSavedItems((prev) => prev.filter((item) => item.id !== id));
      showNotice("success", "Saved item removed.");
      loadUserWorkspace();
    } catch (err) {
      showNotice("error", err.message);
    }
  }

  async function handleCreateTemplate(payload) {
    const res = await api.createTemplate(payload);
    setTemplates((prev) => [...prev, res.template]);
    showNotice("success", res.message || "Template saved.");
    loadUserWorkspace();
  }

  async function handleDeleteTemplate(id) {
    try {
      await api.deleteTemplate(id);
      setTemplates((prev) => prev.filter((tpl) => tpl.id !== id));
      showNotice("success", "Template removed.");
      loadUserWorkspace();
    } catch (err) {
      showNotice("error", err.message);
    }
  }

  async function handleSavePreferences(payload) {
    try {
      const res = await api.updatePreferences(payload);
      if (res.preferences) {
        setPreferences((prev) => ({ ...prev, ...res.preferences }));
      }
      showNotice("success", res.message || "Preferences updated.");
      loadUserWorkspace();
    } catch (err) {
      showNotice("error", err.message);
    }
  }

  return (
    <>
      <FerrisWheelBackdrop
        theme={preferences.theme}
        divisions={preferences.ferrisDivisions}
        spinning={spinning}
      />

      <main className="revtop-shell">
        <Navbar
          user={user}
          health={health}
          language={preferences.language}
          activeTab={activeTab}
          hasSummary={Boolean(generatedResult?.summary)}
          questionCount={generatedResult?.questions?.length || 0}
          ferrisDivisions={preferences.ferrisDivisions}
          spinning={spinning}
          onToggleSpin={() => setSpinning((prev) => !prev)}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            setBanner(null);
          }}
          onOpenAuth={() => setShowAuth((prev) => !prev)}
          onLogout={handleLogout}
        />

        {banner && (
          <div
            className={`alert-banner ${banner.type}`}
            role="status"
            data-testid="status-banner"
          >
            {banner.text}
          </div>
        )}

        {showAuth && !user && (
          <AuthPanel
            language={preferences.language}
            onAuthSuccess={handleAuthSuccess}
            onCancel={() => setShowAuth(false)}
          />
        )}

        <div className="page-view" key={activeTab}>
          {activeTab === "studio" && (
            <ContentStudio
              templates={templates}
              language={preferences.language}
              generating={generating}
              onGenerate={handleGenerate}
            />
          )}

          {activeTab === "summary" && (
            <SummaryCard
              summary={generatedResult?.summary || null}
              language={preferences.language}
              summaryLength={generatedResult?.summaryLength || "medium"}
              canChangeLength={Boolean(generatedResult?.source?.extractedText)}
              changingLength={changingSummaryLength}
              onChangeLength={handleChangeSummaryLength}
              canSave={Boolean(user)}
              onSaveSummary={handleSaveSummary}
              hasQuestions={Boolean(generatedResult?.questions?.length)}
              onGoToStudio={() => setActiveTab("studio")}
              onGoToQuiz={() => setActiveTab("quiz")}
            />
          )}

          {activeTab === "quiz" && (
            <QuizPlayer
              questions={generatedResult?.questions || []}
              language={preferences.language}
              source={generatedResult?.source}
              provider={generatedResult?.provider}
              canSave={Boolean(user)}
              onSaveQuestion={handleSaveQuestion}
              onSaveAll={handleSaveAllQuestions}
              onEvaluateOpenAnswers={handleEvaluateOpenAnswers}
              hasSummary={Boolean(generatedResult?.summary)}
              onGoToSummary={() => setActiveTab("summary")}
              onGoToStudio={() => setActiveTab("studio")}
            />
          )}

          {activeTab === "library" && (
            <SavedLibrary
              user={user}
              language={preferences.language}
              items={savedItems}
              concepts={savedConcepts}
              sources={savedSources}
              loading={loadingLibrary}
              filters={libraryFilters}
              onFilterChange={setLibraryFilters}
              onRefresh={loadLibrary}
              onDelete={handleDeleteSaved}
              onRequestAuth={() => setShowAuth(true)}
            />
          )}

          {activeTab === "templates" && (
            <TemplateManager
              user={user}
              language={preferences.language}
              templates={templates}
              onCreate={handleCreateTemplate}
              onDelete={handleDeleteTemplate}
              onRequestAuth={() => setShowAuth(true)}
            />
          )}

          {activeTab === "settings" && (
            <PreferencesPanel
              user={user}
              preferences={preferences}
              analytics={analytics}
              spinning={spinning}
              onToggleSpin={() => setSpinning((prev) => !prev)}
              onLivePreviewPreferences={(next) =>
                setPreferences((prev) => ({ ...prev, ...next }))
              }
              onSavePreferences={handleSavePreferences}
              onRefreshAnalytics={loadUserWorkspace}
              onRequestAuth={() => setShowAuth(true)}
            />
          )}
        </div>
      </main>
      {showScrollTop && (
        <button
          type="button"
          className="scroll-to-top"
          aria-label="Scroll to top"
          title="Scroll to top"
          onClick={() =>
            window.scrollTo({
              top: 0,
              behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)")
                ?.matches
                ? "auto"
                : "smooth"
            })
          }
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m18 15-6-6-6 6" />
          </svg>
        </button>
      )}
    </>
  );
}
