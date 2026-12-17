const TOKEN_KEY = "revtop_jwt_token";

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

async function requestJson(url, options = {}) {
  const token = options.token ?? getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    const err = new Error(data.error || data.message || `Request failed (${response.status})`);
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  getHealth: () => requestJson("/api/health"),

  register: (payload) =>
    requestJson("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  login: (payload) =>
    requestJson("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  getMe: () => requestJson("/api/auth/me"),

  generate: (payload) => {
    if (payload.inputType === "document") {
      const formData = new FormData();
      formData.append("inputType", "document");
      if (payload.file) formData.append("document", payload.file);
      formData.append("questionTypes", JSON.stringify(payload.questionTypes));
      formData.append("difficulty", payload.difficulty);
      formData.append("numQuestions", String(payload.numQuestions));
      formData.append("includeSummary", String(payload.includeSummary));
      formData.append("summaryLength", payload.summaryLength || "medium");
      formData.append("language", payload.language || "en");
      if (payload.templateId) formData.append("templateId", String(payload.templateId));
      if (payload.apiKey) formData.append("apiKey", payload.apiKey);
      if (payload.provider) formData.append("provider", payload.provider);
      if (payload.model) formData.append("model", payload.model);
      if (payload.customBaseUrl) formData.append("customBaseUrl", payload.customBaseUrl);
      return requestJson("/api/generate", { method: "POST", body: formData });
    }
    return requestJson("/api/generate", {
      method: "POST",
      body: JSON.stringify({
        inputType: payload.inputType,
        content: payload.content,
        questionTypes: payload.questionTypes,
        difficulty: payload.difficulty,
        numQuestions: payload.numQuestions,
        includeSummary: payload.includeSummary,
        summaryLength: payload.summaryLength || "medium",
        language: payload.language || "en",
        templateId: payload.templateId || undefined,
        apiKey: payload.apiKey || "",
        provider: payload.provider || undefined,
        model: payload.model || "",
        customBaseUrl: payload.customBaseUrl || ""
      })
    });
  },

  regenerateSummary: (payload) =>
    requestJson("/api/generate/summary", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  evaluateAnswers: (payload) =>
    requestJson("/api/generate/evaluate", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  listQuestions: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.type) qs.set("type", params.type);
    if (params.difficulty) qs.set("difficulty", params.difficulty);
    if (params.concept) qs.set("concept", params.concept);
    if (params.source) qs.set("source", params.source);
    if (params.inputType) qs.set("inputType", params.inputType);
    if (params.q) qs.set("q", params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return requestJson(`/api/questions${suffix}`);
  },

  saveQuestions: (payload) =>
    requestJson("/api/questions", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  deleteQuestion: (id) =>
    requestJson(`/api/questions/${id}`, { method: "DELETE" }),

  listTemplates: () => requestJson("/api/templates"),

  createTemplate: (payload) =>
    requestJson("/api/templates", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  deleteTemplate: (id) =>
    requestJson(`/api/templates/${id}`, { method: "DELETE" }),

  getPreferences: () => requestJson("/api/preferences"),

  updatePreferences: (payload) =>
    requestJson("/api/preferences", {
      method: "PUT",
      body: JSON.stringify(payload)
    }),

  getAnalytics: () => requestJson("/api/analytics")
};
