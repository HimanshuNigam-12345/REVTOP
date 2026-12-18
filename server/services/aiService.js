import { z } from "zod";
import { env } from "../config/env.js";

export const QUESTION_TYPES = [
  "mcq",
  "fill_in_the_blank",
  "matching",
  "true_false",
  "short_answer",
  "long_answer"
];

export const DIFFICULTIES = ["easy", "medium", "hard"];
export const SUMMARY_LENGTHS = ["short", "medium", "detailed"];
export const AI_PROVIDERS = [
  "auto",
  "gemini",
  "openai",
  "anthropic",
  "groq",
  "openrouter",
  "xai",
  "deepseek",
  "mistral",
  "custom",
  "local"
];

const MAX_CONCEPT_LABEL_LENGTH = 40;
const conceptSchema = z
  .string()
  .trim()
  .transform((concept) => {
    const label = concept.replace(/\s+/g, " ");
    const characters = Array.from(label);
    if (characters.length <= MAX_CONCEPT_LABEL_LENGTH) return label;

    const truncated = characters
      .slice(0, MAX_CONCEPT_LABEL_LENGTH - 1)
      .join("");
    const wordBoundary = truncated.lastIndexOf(" ");
    const shortened = wordBoundary > 0 ? truncated.slice(0, wordBoundary) : truncated;
    return `${shortened.trimEnd()}…`;
  })
  .optional();

const OPENAI_COMPATIBLE_PROVIDERS = {
  openai: {
    label: "OpenAI",
    endpoint: "https://api.openai.com/v1/chat/completions",
    defaultModel: "gpt-4o-mini"
  },
  groq: {
    label: "Groq",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    defaultModel: "llama-3.3-70b-versatile"
  },
  openrouter: {
    label: "OpenRouter",
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
    defaultModel: "openai/gpt-4o-mini",
    extraHeaders: {
      "HTTP-Referer": "https://revtop.local",
      "X-Title": "REVTOP Learning Assistant"
    }
  },
  xai: {
    label: "xAI Grok",
    endpoint: "https://api.x.ai/v1/chat/completions",
    defaultModel: "grok-3-mini"
  },
  deepseek: {
    label: "DeepSeek",
    endpoint: "https://api.deepseek.com/chat/completions",
    defaultModel: "deepseek-chat"
  },
  mistral: {
    label: "Mistral",
    endpoint: "https://api.mistral.ai/v1/chat/completions",
    defaultModel: "mistral-small-latest"
  }
};

export function detectProviderFromApiKey(apiKey) {
  const key = String(apiKey || "").trim();
  if (!key) return null;
  if (key.startsWith("AIza")) return "gemini";
  if (key.startsWith("sk-ant-")) return "anthropic";
  if (key.startsWith("gsk_")) return "groq";
  if (key.startsWith("sk-or-")) return "openrouter";
  if (key.startsWith("xai-")) return "xai";
  if (key.startsWith("sk-")) return "openai";
  return null;
}

export function resolveAiProvider({ provider, apiKey, customBaseUrl }) {
  const trimmedCustom = String(customBaseUrl || env.aiCustomBaseUrl || "").trim();
  const requested = String(provider || "").trim().toLowerCase();

  if (requested === "local") return "local";
  if (trimmedCustom && (!requested || requested === "auto" || requested === "custom")) {
    return "custom";
  }
  if (requested && requested !== "auto") {
    return requested;
  }

  const detected = detectProviderFromApiKey(apiKey);
  if (detected) return detected;

  const fallback = String(env.aiProvider || "gemini").toLowerCase();
  return fallback === "auto" ? "gemini" : fallback;
}

export function normalizeChatCompletionsEndpoint(baseUrl) {
  const raw = String(baseUrl || "").trim();
  if (!raw) {
    throw new AiGenerationError(
      "Custom provider requires a Base URL (e.g. https://api.together.xyz/v1 or http://localhost:11434/v1).",
      400
    );
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new AiGenerationError("Invalid Custom AI Base URL.", 400);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AiGenerationError("Custom AI Base URL must use http or https.", 400);
  }
  const host = parsed.hostname.toLowerCase();
  if (host === "169.254.169.254" || host === "metadata.google.internal") {
    throw new AiGenerationError("Access to cloud metadata endpoints is blocked.", 400);
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  if (cleanPath.endsWith("/chat/completions")) {
    return parsed.toString();
  }
  if (cleanPath.endsWith("/v1")) {
    parsed.pathname = `${cleanPath}/chat/completions`;
    return parsed.toString();
  }
  parsed.pathname = `${cleanPath}/v1/chat/completions`;
  return parsed.toString();
}

const mcqSchema = z.object({
  type: z.literal("mcq"),
  difficulty: z.enum(["easy", "medium", "hard"]),
  concept: conceptSchema,
  questionText: z.string().min(5),
  options: z.array(z.string().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(1).default("Review the source text for details.")
});

const fillBlankSchema = z.object({
  type: z.literal("fill_in_the_blank"),
  difficulty: z.enum(["easy", "medium", "hard"]),
  concept: conceptSchema,
  questionText: z.string().min(5),
  answer: z.string().min(1),
  options: z.array(z.string().min(1)).min(2).max(6).optional(),
  explanation: z.string().min(1).default("Based on the source material.")
});

const trueFalseSchema = z.object({
  type: z.literal("true_false"),
  difficulty: z.enum(["easy", "medium", "hard"]),
  concept: conceptSchema,
  questionText: z.string().min(5),
  answer: z.boolean(),
  explanation: z.string().min(1).default("Check the source statement.")
});

const matchingSchema = z.object({
  type: z.literal("matching"),
  difficulty: z.enum(["easy", "medium", "hard"]),
  concept: conceptSchema,
  questionText: z.string().min(5),
  pairs: z
    .array(
      z.object({
        term: z.string().min(1),
        match: z.string().min(1)
      })
    )
    .min(2),
  explanation: z.string().min(1).default("Match each concept with its description.")
});

const openAnswerSchema = z.object({
  type: z.enum(["short_answer", "long_answer"]),
  difficulty: z.enum(["easy", "medium", "hard"]),
  concept: conceptSchema,
  questionText: z.string().min(5),
  sampleAnswer: z.string().min(1),
  explanation: z.string().min(1).default("Key points from the passage.")
});

export const generatedQuestionSchema = z.discriminatedUnion("type", [
  mcqSchema,
  fillBlankSchema,
  trueFalseSchema,
  matchingSchema,
  openAnswerSchema
]);

export const summarySchema = z.object({
  concept: conceptSchema,
  overview: z.string().min(10),
  keyPoints: z.array(z.string().min(3)).min(1).max(10)
});

export const aiOutputSchema = z.object({
  summary: summarySchema.nullable().default(null),
  questions: z.array(generatedQuestionSchema).min(1)
});

export class AiGenerationError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = "AiGenerationError";
    this.statusCode = statusCode;
  }
}

export function stripMarkdownCodeFences(raw) {
  return String(raw || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

export function parseAndValidateAiJson(rawText, schema = aiOutputSchema) {
  const cleaned = stripMarkdownCodeFences(rawText);
  let parsedJson;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    throw new AiGenerationError("AI provider returned invalid JSON.");
  }

  const result = schema.safeParse(parsedJson);
  if (!result.success) {
    throw new AiGenerationError(
      `AI response failed schema validation: ${result.error.issues[0]?.message || "invalid structure"}`
    );
  }
  return result.data;
}

function splitSentences(text) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 15);
}

function extractKeyTerms(text) {
  const stopWords = new Set([
    "about", "above", "after", "again", "against", "because", "before", "being",
    "between", "could", "during", "every", "first", "found", "having", "other",
    "should", "since", "small", "state", "still", "study", "their", "there",
    "these", "thing", "think", "those", "three", "through", "under", "using",
    "where", "which", "while", "would", "often", "within", "without", "among"
  ]);

  const counts = new Map();
  const words = text.match(/\b[A-Za-z][A-Za-z0-9-]{4,}\b/g) || [];
  for (const rawWord of words) {
    const lower = rawWord.toLowerCase();
    if (stopWords.has(lower)) continue;
    if (!counts.has(lower)) {
      counts.set(lower, { display: rawWord, count: 0 });
    }
    counts.get(lower).count += 1;
  }

  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)
    .map((entry) => entry.display);
}

function buildLocalSummary(content, sentences, summaryLength = "medium") {
  const cleanSentences = sentences.map((s) => s.replace(/\s+/g, " "));
  if (summaryLength === "short") {
    return {
      overview: cleanSentences[0] || content.slice(0, 140).trim(),
      keyPoints: (cleanSentences.length >= 2
        ? cleanSentences.slice(0, 2)
        : [content.slice(0, 100).trim()]
      ).map((s) => (s.length > 110 ? `${s.slice(0, 107)}...` : s))
    };
  }
  if (summaryLength === "detailed") {
    const detailedOverview =
      cleanSentences.slice(0, 4).join(" ") || content.slice(0, 480).trim();
    const extraBullets =
      cleanSentences.length >= 2
        ? cleanSentences.slice(0, 7)
        : [content.slice(0, 220).trim()];
    return {
      overview: detailedOverview,
      keyPoints: extraBullets
    };
  }
  return {
    overview: cleanSentences.slice(0, 2).join(" ") || content.slice(0, 240).trim(),
    keyPoints:
      cleanSentences.length >= 2
        ? cleanSentences.slice(0, 4)
        : [content.slice(0, 140).trim()]
  };
}

/**
 * Deterministic topic-grounded local generator for offline mode and automated tests.
 */
export function generateLocalLearningContent({
  content,
  questionTypes = ["mcq"],
  difficulty = "medium",
  numQuestions = 4,
  includeSummary = true,
  summaryLength = "medium",
  templateText = ""
}) {
  const types = questionTypes.length > 0 ? questionTypes : ["mcq"];
  const sentences = splitSentences(content);
  const terms = extractKeyTerms(content);
  const fallbackTerms = [
    "Core Concept",
    "Primary Process",
    "Key Principle",
    "Supporting Mechanism",
    "System Output",
    "Foundational Rule"
  ];
  const pool = [...terms, ...fallbackTerms];

  const primaryConcept = terms[0] || "General Study";
  const summary = includeSummary
    ? {
        concept: primaryConcept,
        ...buildLocalSummary(content, sentences, summaryLength)
      }
    : null;

  const questions = [];
  for (let i = 0; i < numQuestions; i += 1) {
    const qType = types[i % types.length];
    const sentence =
      sentences[i % Math.max(sentences.length, 1)] || content.slice(0, 160);
    const term = pool[i % pool.length];
    const d1 = pool[(i + 1) % pool.length];
    const d2 = pool[(i + 2) % pool.length];
    const d3 = pool[(i + 3) % pool.length];

    if (qType === "mcq") {
      const correctIndex = i % 4;
      const distractors = [
        `An unrelated process outside ${d1}`,
        `A deprecated rule replacing ${d2}`,
        `An optional constraint tied to ${d3}`
      ];
      const options = [...distractors];
      options.splice(correctIndex, 0, `${term} (${sentence.slice(0, 55)}...)`);

      questions.push({
        type: "mcq",
        difficulty,
        concept: term,
        questionText: `[${difficulty.toUpperCase()}] Which concept best aligns with: "${sentence.slice(0, 110)}"?`,
        options,
        correctIndex,
        explanation: `Grounded in the study material: "${sentence.slice(0, 140)}"`
      });
    } else if (qType === "fill_in_the_blank") {
      const blanked = sentence.includes(term)
        ? sentence.replace(term, "_____")
        : `In this topic, _____ plays a key role: ${sentence.slice(0, 90)}`;
      const blankOptions = [...new Set([d1, d2, d3])].filter(
        (opt) => opt.toLowerCase() !== term.toLowerCase()
      );
      while (blankOptions.length < 3) {
        blankOptions.push(fallbackTerms[blankOptions.length]);
      }
      const options = blankOptions.slice(0, 3);
      options.splice(i % 4, 0, term);

      questions.push({
        type: "fill_in_the_blank",
        difficulty,
        concept: term,
        questionText: blanked,
        answer: term,
        options,
        explanation: `The missing key term from the source passage is "${term}".`
      });
    } else if (qType === "true_false") {
      const isTrue = i % 2 === 0;
      questions.push({
        type: "true_false",
        difficulty,
        concept: term,
        questionText: isTrue
          ? `True or False: ${sentence}`
          : `True or False: The passage states that ${term} is completely unrelated to ${d1}.`,
        answer: isTrue,
        explanation: isTrue
          ? "Directly supported by the provided text."
          : `Contradicts the relationship described in the passage around ${term}.`
      });
    } else if (qType === "matching") {
      questions.push({
        type: "matching",
        difficulty,
        concept: term,
        questionText: `Match each key term from the passage to its contextual focus${templateText ? " (custom template applied)" : ""}:`,
        pairs: [
          { term, match: `Central concept highlighted in: ${sentence.slice(0, 60)}` },
          { term: d1, match: `Related topic element appearing alongside ${term}` },
          { term: d2, match: `Secondary concept referenced in the study material` }
        ],
        explanation: "Review how each term connects to the main topic."
      });
    } else if (qType === "short_answer") {
      questions.push({
        type: "short_answer",
        difficulty,
        concept: term,
        questionText: `Briefly explain the significance of "${term}" based on the study material.`,
        sampleAnswer: sentence,
        explanation: "A concise 1-2 sentence explanation referencing the core idea."
      });
    } else {
      questions.push({
        type: "long_answer",
        difficulty,
        concept: term,
        questionText: `Provide a detailed analysis of "${term}" and how it connects to "${d1}" in the provided content.`,
        sampleAnswer: `${sentence} ${sentences[(i + 1) % Math.max(sentences.length, 1)] || ""}`.trim(),
        explanation: "Include definitions, relationships, and concrete examples from the text."
      });
    }
  }

  return aiOutputSchema.parse({ summary, questions });
}

function getSummaryLengthInstruction(summaryLength = "medium") {
  if (summaryLength === "short") {
    return "Short & crisp: 1-2 concise sentences for overview and 2-3 brief keyPoints.";
  }
  if (summaryLength === "detailed") {
    return "Detailed & comprehensive: 4-6 thorough sentences for overview and 6-8 rich keyPoints covering nuances and examples.";
  }
  return "Balanced medium length: 2-3 clear sentences for overview and 4 keyPoints.";
}

const LANGUAGE_NAMES = {
  en: "English",
  es: "Spanish",
  fr: "French",
  hi: "Hindi"
};

export function resolveLanguageName(code = "en") {
  const normalized = String(code || "en").trim().toLowerCase();
  return LANGUAGE_NAMES[normalized] || normalized || "English";
}

function buildPrompt({
  content,
  questionTypes,
  difficulty,
  numQuestions,
  includeSummary,
  summaryLength = "medium",
  language = "en",
  templateText
}) {
  const targetLanguage = resolveLanguageName(language);
  const languageRule =
    targetLanguage === "English"
      ? "Write all generated text values in English."
      : `Write ALL natural-language values (summary concept, overview, keyPoints, questionText, options, answer, pairs, sampleAnswer, explanation) in ${targetLanguage}. Keep all JSON property keys and enum values ("type", "difficulty") strictly in English.`;

  return `You are REVTOP, an AI-powered educational learning assistant.
${languageRule}
Analyze the study material below and return ONLY valid JSON (no markdown fences) matching this exact structure:
{
  "summary": ${includeSummary ? `{ "concept": "same concise topic label for every summary length (2-4 words, 40 characters maximum; never a sentence)", "overview": "string", "keyPoints": ["string", "..."] } // Summary length: ${summaryLength} (${getSummaryLengthInstruction(summaryLength)})` : "null"},
  "questions": [
    // Generate ${numQuestions} questions distributed across types: ${questionTypes.join(", ")}
    // Difficulty: ${difficulty}
    // Include "concept": "short topic/concept tag (1-4 words, no more than 40 characters)" on every question; never use a full question or sentence.
    // Supported shapes:
    // MCQ: { "type": "mcq", "difficulty": "${difficulty}", "concept": "...", "questionText": "...", "options": ["A","B","C","D"], "correctIndex": 0, "explanation": "..." }
    // Fill in blank (MUST include 4 plausible word/phrase choices containing the exact answer): { "type": "fill_in_the_blank", "difficulty": "${difficulty}", "concept": "...", "questionText": "... _____ ...", "answer": "exact word/phrase", "options": ["exact word/phrase","distractor1","distractor2","distractor3"], "explanation": "..." }
    // True/False: { "type": "true_false", "difficulty": "${difficulty}", "concept": "...", "questionText": "...", "answer": true, "explanation": "..." }
    // Matching: { "type": "matching", "difficulty": "${difficulty}", "concept": "...", "questionText": "...", "pairs": [{"term":"...","match":"..."}], "explanation": "..." }
    // Short/Long answer: { "type": "short_answer" | "long_answer", "difficulty": "${difficulty}", "concept": "...", "questionText": "...", "sampleAnswer": "...", "explanation": "..." }
  ]
}
${templateText ? `\nCustom Template Instructions:\n${templateText}\n` : ""}
Study Material:
"""
${content}
"""`;
}

function extractReadableApiError(errText) {
  try {
    const parsed = JSON.parse(errText);
    if (parsed?.error?.message) return parsed.error.message;
    if (parsed?.message) return parsed.message;
  } catch {
    // non-JSON body
  }
  return errText.slice(0, 180) || "Request failed";
}

async function callGemini({ apiKey, model, prompt, fetchImpl, schema = aiOutputSchema }) {
  const primary = (model || env.geminiModel || "gemini-2.5-flash").trim();
  const candidateModels = [...new Set([primary, "gemini-2.5-flash-lite"])];
  let lastError = null;

  for (const modelName of candidateModels) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetchImpl(endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: "application/json"
          }
        })
      });

      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) {
          throw new AiGenerationError("Gemini API returned an empty response.");
        }
        return parseAndValidateAiJson(text, schema);
      }

      const errText = await res.text().catch(() => "");
      const readable = extractReadableApiError(errText);
      lastError = new AiGenerationError(
        `Gemini API error (${res.status}): ${readable}`,
        502
      );

      const isTransient = res.status === 503 || res.status === 429;
      if (isTransient && attempt === 0) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      if (isTransient || res.status === 404) {
        break; // try next fallback model
      }
      throw lastError;
    }
  }

  throw lastError;
}

async function callAnthropic({ apiKey, model, prompt, fetchImpl, schema = aiOutputSchema }) {
  const effectiveModel = (model || env.aiModel || "claude-3-5-haiku-latest").trim();
  const res = await fetchImpl("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: effectiveModel,
      max_tokens: 4096,
      temperature: 0.4,
      system: "Return strictly valid JSON only without markdown fences.",
      messages: [{ role: "user", content: prompt }]
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new AiGenerationError(
      `Anthropic API error (${res.status}): ${extractReadableApiError(errText)}`,
      502
    );
  }

  const data = await res.json();
  const text = data?.content?.[0]?.text;
  if (!text) {
    throw new AiGenerationError("Anthropic API returned an empty response.");
  }
  return parseAndValidateAiJson(text, schema);
}

async function callOpenAiCompatible({
  providerKey,
  apiKey,
  model,
  customBaseUrl,
  prompt,
  fetchImpl,
  schema = aiOutputSchema
}) {
  const preset = OPENAI_COMPATIBLE_PROVIDERS[providerKey];
  const endpoint =
    providerKey === "custom"
      ? normalizeChatCompletionsEndpoint(customBaseUrl || env.aiCustomBaseUrl)
      : preset.endpoint;
  const label = preset?.label || "Custom AI";
  const effectiveModel = (
    model ||
    env.aiModel ||
    preset?.defaultModel ||
    "gpt-4o-mini"
  ).trim();

  const headers = {
    "Content-Type": "application/json",
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    ...(preset?.extraHeaders || {})
  };

  const makePayload = (includeResponseFormat) => ({
    model: effectiveModel,
    temperature: 0.4,
    ...(includeResponseFormat ? { response_format: { type: "json_object" } } : {}),
    messages: [
      { role: "system", content: "Return strictly valid JSON only." },
      { role: "user", content: prompt }
    ]
  });

  let res = await fetchImpl(endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers,
    body: JSON.stringify(makePayload(true))
  });

  // Some OpenAI-compatible servers reject response_format: json_object
  if (res.status === 400) {
    const firstErr = await res.text().catch(() => "");
    if (/response_format|json_object/i.test(firstErr)) {
      res = await fetchImpl(endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers,
        body: JSON.stringify(makePayload(false))
      });
    } else {
      throw new AiGenerationError(
        `${label} API error (400): ${extractReadableApiError(firstErr)}`,
        502
      );
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new AiGenerationError(
      `${label} API error (${res.status}): ${extractReadableApiError(errText)}`,
      502
    );
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new AiGenerationError(`${label} API returned an empty response.`);
  }
  return parseAndValidateAiJson(text, schema);
}

async function dispatchAiCall({
  provider,
  apiKey,
  model,
  customBaseUrl,
  prompt,
  fetchImpl,
  schema
}) {
  if (provider === "gemini") {
    return callGemini({ apiKey, model, prompt, fetchImpl, schema });
  }
  if (provider === "anthropic") {
    return callAnthropic({ apiKey, model, prompt, fetchImpl, schema });
  }
  if (provider === "custom" || OPENAI_COMPATIBLE_PROVIDERS[provider]) {
    return callOpenAiCompatible({
      providerKey: provider,
      apiKey,
      model,
      customBaseUrl,
      prompt,
      fetchImpl,
      schema
    });
  }
  throw new AiGenerationError(`Unsupported AI provider: ${provider}`, 400);
}

export async function generateLearningContent(
  options,
  { fetchImpl = fetch } = {}
) {
  const {
    content,
    questionTypes = ["mcq"],
    difficulty = "medium",
    numQuestions = 4,
    includeSummary = true,
    summaryLength = "medium",
    language = "en",
    templateText = "",
    apiKey = "",
    provider,
    model = "",
    customBaseUrl = ""
  } = options;

  const effectiveKey = (apiKey || env.aiApiKey || "").trim();
  const effectiveCustomUrl = (customBaseUrl || env.aiCustomBaseUrl || "").trim();
  const resolvedProvider = resolveAiProvider({
    provider: provider ?? (apiKey ? "auto" : env.aiProvider),
    apiKey: effectiveKey,
    customBaseUrl: effectiveCustomUrl
  });

  if (
    resolvedProvider === "local" ||
    ((!effectiveKey && resolvedProvider !== "custom") ||
      effectiveKey === "mock" ||
      effectiveKey === "local")
  ) {
    const data = generateLocalLearningContent({
      content,
      questionTypes,
      difficulty,
      numQuestions,
      includeSummary,
      summaryLength,
      templateText
    });
    return { ...data, summaryLength, language, provider: "local" };
  }

  const prompt = buildPrompt({
    content,
    questionTypes,
    difficulty,
    numQuestions,
    includeSummary,
    summaryLength,
    language,
    templateText
  });

  const data = await dispatchAiCall({
    provider: resolvedProvider,
    apiKey: effectiveKey,
    model,
    customBaseUrl: effectiveCustomUrl,
    prompt,
    fetchImpl,
    schema: aiOutputSchema
  });

  return { ...data, summaryLength, language, provider: resolvedProvider };
}

export async function generateSummaryOnly(
  {
    content,
    summaryLength = "medium",
    language = "en",
    apiKey = "",
    provider,
    model = "",
    customBaseUrl = ""
  },
  { fetchImpl = fetch } = {}
) {
  const effectiveKey = (apiKey || env.aiApiKey || "").trim();
  const effectiveCustomUrl = (customBaseUrl || env.aiCustomBaseUrl || "").trim();
  const resolvedProvider = resolveAiProvider({
    provider: provider ?? (apiKey ? "auto" : env.aiProvider),
    apiKey: effectiveKey,
    customBaseUrl: effectiveCustomUrl
  });

  if (
    resolvedProvider === "local" ||
    ((!effectiveKey && resolvedProvider !== "custom") ||
      effectiveKey === "mock" ||
      effectiveKey === "local")
  ) {
    const sentences = splitSentences(content);
    return {
      summary: buildLocalSummary(content, sentences, summaryLength),
      summaryLength,
      language,
      provider: "local"
    };
  }

  const targetLanguage = resolveLanguageName(language);
  const prompt = `You are REVTOP, an AI-powered learning assistant.
Write all summary text values (concept, overview, keyPoints) in ${targetLanguage}.
Keep the concept label as a short topic name, not a description of the summary.
Summarize the study material below at "${summaryLength}" length (${getSummaryLengthInstruction(summaryLength)}).
Return ONLY valid JSON matching:
{ "concept": "same 2-4 word topic label at every summary length, 40 characters maximum", "overview": "string", "keyPoints": ["string", "..."] }

Study Material:
"""
${content}
"""`;

  const summary = await dispatchAiCall({
    provider: resolvedProvider,
    apiKey: effectiveKey,
    model,
    customBaseUrl: effectiveCustomUrl,
    prompt,
    fetchImpl,
    schema: summarySchema
  });

  return { summary, summaryLength, language, provider: resolvedProvider };
}

const evaluationResponseSchema = z.object({
  evaluations: z.array(
    z.object({
      index: z.number().int().min(0),
      earned: z.number().min(0).max(1),
      status: z.enum(["correct", "partial", "wrong"]),
      feedback: z.string().min(1),
      matchedConcepts: z.array(z.string()).default([]),
      missingConcepts: z.array(z.string()).default([])
    })
  )
});

export async function evaluateOpenAnswersWithAi(
  {
    items = [],
    language = "en",
    apiKey = "",
    provider,
    model = "",
    customBaseUrl = ""
  },
  { fetchImpl = fetch } = {}
) {
  const effectiveKey = (apiKey || env.aiApiKey || "").trim();
  const effectiveCustomUrl = (customBaseUrl || env.aiCustomBaseUrl || "").trim();
  const resolvedProvider = resolveAiProvider({
    provider: provider ?? (apiKey ? "auto" : env.aiProvider),
    apiKey: effectiveKey,
    customBaseUrl: effectiveCustomUrl
  });

  if (
    items.length === 0 ||
    resolvedProvider === "local" ||
    ((!effectiveKey && resolvedProvider !== "custom") ||
      effectiveKey === "mock" ||
      effectiveKey === "local")
  ) {
    return null;
  }

  const targetLanguage = resolveLanguageName(language);
  const prompt = `You are an automated educational rubric grader.
Write "feedback", "matchedConcepts", and "missingConcepts" in ${targetLanguage}. Keep JSON keys and "status" enum strictly in English.
Grade each student answer against the question and reference sampleAnswer using semantic meaning (synonyms and paraphrasing count as correct, contradictions count as wrong).
Score earned as 1 (accurate and covers core concepts), 0.5 (partially correct or incomplete), or 0 (incorrect, contradictory, or blank).
Return ONLY valid JSON:
{
  "evaluations": [
    {
      "index": 0,
      "earned": 1,
      "status": "correct" | "partial" | "wrong",
      "feedback": "short actionable formative feedback",
      "matchedConcepts": ["concept1"],
      "missingConcepts": ["concept2"]
    }
  ]
}

Items to grade:
${JSON.stringify(items, null, 2)}`;

  const data = await dispatchAiCall({
    provider: resolvedProvider,
    apiKey: effectiveKey,
    model,
    customBaseUrl: effectiveCustomUrl,
    prompt,
    fetchImpl,
    schema: evaluationResponseSchema
  });

  return { evaluations: data.evaluations, provider: resolvedProvider };
}
