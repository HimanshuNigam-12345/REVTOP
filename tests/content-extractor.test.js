import "./helpers/testEnv.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  ContentExtractionError,
  assertSafeExternalUrl,
  extractFromDocument,
  extractFromText,
  extractFromUrl,
  extractTextFromHtml,
  normalizeText
} from "../server/services/contentExtractor.js";
import {
  AiGenerationError,
  QUESTION_TYPES,
  detectProviderFromApiKey,
  generateLearningContent,
  normalizeChatCompletionsEndpoint,
  parseAndValidateAiJson,
  resolveAiProvider
} from "../server/services/aiService.js";

import { buildMinimalPdfBuffer } from "./helpers/pdfFixture.js";

test("normalizeText and extractFromText clean whitespace and enforce min length", () => {
  assert.equal(normalizeText("  hello\r\n\r\n\r\nworld \t "), "hello\n\nworld");

  assert.throws(
    () => extractFromText("Too short"),
    (err) => err instanceof ContentExtractionError && err.statusCode === 400
  );

  const result = extractFromText(
    "Photosynthesis converts light energy into chemical energy in plants."
  );
  assert.equal(result.inputType, "text");
  assert.match(result.text, /Photosynthesis converts light energy/);
});

test("assertSafeExternalUrl blocks localhost, private IPs, metadata IPs, and non-http protocols", async () => {
  const blockedUrls = [
    "http://localhost:5000/secret",
    "http://127.0.0.1/api",
    "http://169.254.169.254/latest/meta-data",
    "http://10.0.0.5/internal",
    "http://192.168.1.10/admin",
    "http://[::1]:8080/",
    "ftp://example.com/file.txt"
  ];

  for (const url of blockedUrls) {
    await assert.rejects(
      () => assertSafeExternalUrl(url),
      (err) => err instanceof ContentExtractionError
    );
  }

  // DNS resolving to private IP must also be rejected
  await assert.rejects(
    () =>
      assertSafeExternalUrl("https://rebind.example.com/page", async () => [
        { address: "192.168.0.55", family: 4 }
      ]),
    (err) => err instanceof ContentExtractionError
  );

  const ok = await assertSafeExternalUrl(
    "https://example.com/notes",
    async () => [{ address: "93.184.216.34", family: 4 }]
  );
  assert.equal(ok.hostname, "example.com");
});

test("extractTextFromHtml and extractFromUrl strip scripts/nav and extract main article text", async () => {
  const html = `<!doctype html>
    <html>
      <head><title>Cell Biology Basics</title><script>alert(1)</script></head>
      <body>
        <nav>Home | About</nav>
        <article>
          <h1>Mitochondria</h1>
          <p>Mitochondria generate most of the chemical energy needed to power the cell.</p>
        </article>
        <footer>Copyright 2026</footer>
      </body>
    </html>`;

  const parsedHtml = extractTextFromHtml(html);
  assert.equal(parsedHtml.title, "Cell Biology Basics");
  assert.match(parsedHtml.text, /Mitochondria generate most/);
  assert.doesNotMatch(parsedHtml.text, /alert\(1\)|Copyright/);

  const extracted = await extractFromUrl("https://example.com/bio", {
    dnsLookup: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchImpl: async () =>
      new Response(html, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" }
      })
  });
  assert.equal(extracted.inputType, "url");
  assert.equal(extracted.title, "Cell Biology Basics");
  assert.match(extracted.text, /Mitochondria generate/);
});

test("extractFromDocument parses .txt and .pdf buffers and rejects unsupported extensions", async () => {
  const txtResult = await extractFromDocument({
    originalname: "notes.txt",
    buffer: Buffer.from(
      "Newton's second law states that force equals mass times acceleration.",
      "utf8"
    )
  });
  assert.equal(txtResult.inputType, "document");
  assert.match(txtResult.text, /Newton's second law/);

  const pdfBuffer = buildMinimalPdfBuffer(
    "HTTP is a stateless application layer protocol used for web communication."
  );
  const pdfResult = await extractFromDocument({
    originalname: "http-notes.pdf",
    buffer: pdfBuffer
  });
  assert.equal(pdfResult.inputType, "document");
  assert.match(pdfResult.text, /HTTP is a stateless/);

  await assert.rejects(
    () =>
      extractFromDocument({
        originalname: "malware.exe",
        buffer: Buffer.from("binary content here")
      }),
    (err) => err instanceof ContentExtractionError
  );
});

test("parseAndValidateAiJson validates JSON structure and strips markdown fences", () => {
  const fenced = `\`\`\`json
  {
    "summary": { "overview": "A concise overview of TCP handshakes.", "keyPoints": ["SYN", "SYN-ACK", "ACK"] },
    "questions": [
      {
        "type": "mcq",
        "difficulty": "medium",
        "questionText": "Which step initiates a TCP three-way handshake?",
        "options": ["SYN", "FIN", "RST", "URG"],
        "correctIndex": 0,
        "explanation": "The client sends SYN first."
      }
    ]
  }
  \`\`\``;

  const validated = parseAndValidateAiJson(fenced);
  assert.equal(validated.questions.length, 1);
  assert.equal(validated.questions[0].type, "mcq");
  assert.equal(validated.summary.keyPoints.length, 3);

  assert.throws(
    () => parseAndValidateAiJson("not valid json"),
    (err) => err instanceof AiGenerationError
  );

  assert.throws(
    () =>
      parseAndValidateAiJson(
        JSON.stringify({
          summary: null,
          questions: [{ type: "mcq", difficulty: "easy", questionText: "Bad?", options: ["Only 1"], correctIndex: 0 }]
        })
      ),
    (err) => err instanceof AiGenerationError
  );
});

test("parseAndValidateAiJson keeps concept labels short and limited to four words", () => {
  const longConcept =
    "Comprehensive overview of the C programming language, covering its history and features";
  const validated = parseAndValidateAiJson(
    JSON.stringify({
      summary: {
        concept: longConcept,
        overview: "A concise overview of the topic.",
        keyPoints: ["A key point."]
      },
      questions: [
        {
          type: "mcq",
          difficulty: "medium",
          concept: longConcept,
          questionText: "Which concept is being described?",
          options: ["One", "Two", "Three", "Four"],
          correctIndex: 0,
          explanation: "The answer follows from the material."
        }
      ]
    })
  );

  for (const concept of [
    validated.summary.concept,
    validated.questions[0].concept
  ]) {
    assert.ok(Array.from(concept).length <= 40);
    assert.ok(concept.split(/\s+/).length <= 4);
  }
});

test("generateLearningContent produces all question types + summary in local mode", async () => {
  const result = await generateLearningContent({
    content:
      "Express is a minimal Node.js web framework. Middleware functions handle requests and responses sequentially. PostgreSQL stores relational records and JSONB documents safely.",
    questionTypes: QUESTION_TYPES,
    difficulty: "hard",
    numQuestions: 6,
    includeSummary: true
  });

  assert.equal(result.provider, "local");
  assert.ok(result.summary);
  assert.ok(result.summary.overview.length >= 10);
  assert.ok(result.summary.keyPoints.length >= 1);
  assert.equal(result.questions.length, 6);
  assert.deepEqual(
    result.questions.map((q) => q.type),
    QUESTION_TYPES
  );

  const blankQ = result.questions.find((q) => q.type === "fill_in_the_blank");
  assert.ok(Array.isArray(blankQ.options));
  assert.equal(blankQ.options.length, 4);
  assert.ok(blankQ.options.includes(blankQ.answer));

  const shortSummary = await generateLearningContent({
    content:
      "First key concept explains state. Second sentence covers effects. Third sentence explains memoization. Fourth sentence explains routing. Fifth sentence explains testing.",
    numQuestions: 1,
    summaryLength: "short"
  });
  const detailedSummary = await generateLearningContent({
    content:
      "First key concept explains state. Second sentence covers effects. Third sentence explains memoization. Fourth sentence explains routing. Fifth sentence explains testing.",
    numQuestions: 1,
    summaryLength: "detailed"
  });
  assert.ok(
    detailedSummary.summary.keyPoints.length > shortSummary.summary.keyPoints.length
  );
});

test("generateLearningContent falls back to gemini-2.5-flash-lite when primary Gemini model returns 503", async () => {
  const calledUrls = [];
  const mockFetch = async (url) => {
    calledUrls.push(url);
    if (url.includes("gemini-2.5-flash:")) {
      return new Response(
        JSON.stringify({
          error: { code: 503, message: "Model experiencing high demand." }
        }),
        { status: 503 }
      );
    }
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    summary: {
                      overview: "Fallback model generated overview.",
                      keyPoints: ["Point 1"]
                    },
                    questions: [
                      {
                        type: "mcq",
                        difficulty: "easy",
                        questionText: "What does fallback verify?",
                        options: ["Resilience", "A", "B", "C"],
                        correctIndex: 0,
                        explanation: "Falls back on 503."
                      }
                    ]
                  })
                }
              ]
            }
          }
        ]
      }),
      { status: 200 }
    );
  };

  const result = await generateLearningContent(
    {
      content: "Testing Gemini 503 fallback resilience for REVTOP assistant.",
      apiKey: "test-gemini-key",
      provider: "gemini",
      numQuestions: 1
    },
    { fetchImpl: mockFetch }
  );

  assert.equal(result.provider, "gemini");
  assert.equal(result.questions.length, 1);
  assert.ok(calledUrls.some((u) => u.includes("gemini-2.5-flash:")));
  assert.ok(calledUrls.some((u) => u.includes("gemini-2.5-flash-lite:")));
});

test("detectProviderFromApiKey and resolveAiProvider auto-detect Gemini, OpenAI, Anthropic, Groq, OpenRouter, xAI, and custom URLs", async () => {
  assert.equal(detectProviderFromApiKey("AIzaSyDummyKey123"), "gemini");
  assert.equal(detectProviderFromApiKey("sk-ant-api03-xyz"), "anthropic");
  assert.equal(detectProviderFromApiKey("gsk_abc123"), "groq");
  assert.equal(detectProviderFromApiKey("sk-or-v1-abc"), "openrouter");
  assert.equal(detectProviderFromApiKey("xai-abc123"), "xai");
  assert.equal(detectProviderFromApiKey("sk-proj-abc123"), "openai");

  assert.equal(
    resolveAiProvider({ provider: "auto", apiKey: "gsk_123" }),
    "groq"
  );
  assert.equal(
    resolveAiProvider({
      provider: "auto",
      apiKey: "tok",
      customBaseUrl: "https://api.together.xyz/v1"
    }),
    "custom"
  );
  assert.equal(
    normalizeChatCompletionsEndpoint("https://api.together.xyz/v1"),
    "https://api.together.xyz/v1/chat/completions"
  );

  // Mock Anthropic Messages API dispatch
  const seenUrls = [];
  const anthropicPayload = JSON.stringify({
    content: [
      {
        text: JSON.stringify({
          summary: { overview: "Claude generated summary.", keyPoints: ["Point A"] },
          questions: [
            {
              type: "mcq",
              difficulty: "medium",
              questionText: "Which provider handled this?",
              options: ["Anthropic", "Local", "Other", "None"],
              correctIndex: 0,
              explanation: "Matched sk-ant- prefix."
            }
          ]
        })
      }
    ]
  });

  const claudeResult = await generateLearningContent(
    {
      content: "Testing automatic Anthropic key detection and dispatch.",
      apiKey: "sk-ant-test-key",
      provider: "auto",
      numQuestions: 1
    },
    {
      fetchImpl: async (url) => {
        seenUrls.push(url);
        return new Response(anthropicPayload, { status: 200 });
      }
    }
  );
  assert.equal(claudeResult.provider, "anthropic");
  assert.equal(seenUrls[0], "https://api.anthropic.com/v1/messages");

  // Mock Groq OpenAI-compatible dispatch
  const groqPayload = JSON.stringify({
    choices: [
      {
        message: {
          content: JSON.stringify({
            summary: { overview: "Groq generated summary.", keyPoints: ["Fast"] },
            questions: [
              {
                type: "mcq",
                difficulty: "easy",
                questionText: "Which provider handled gsk_?",
                options: ["Groq", "A", "B", "C"],
                correctIndex: 0,
                explanation: "Matched gsk_ prefix."
              }
            ]
          })
        }
      }
    ]
  });

  const groqResult = await generateLearningContent(
    {
      content: "Testing automatic Groq key detection and OpenAI-compatible dispatch.",
      apiKey: "gsk_test_key",
      provider: "auto",
      numQuestions: 1
    },
    {
      fetchImpl: async (url) => {
        seenUrls.push(url);
        return new Response(groqPayload, { status: 200 });
      }
    }
  );
  assert.equal(groqResult.provider, "groq");
  assert.equal(seenUrls[1], "https://api.groq.com/openai/v1/chat/completions");
});

test("generateLearningContent injects target language instructions into AI prompts", async () => {
  let capturedPrompt = "";
  const mockResponse = JSON.stringify({
    choices: [
      {
        message: {
          content: JSON.stringify({
            summary: {
              concept: "Fotosíntesis",
              overview: "Resumen en español.",
              keyPoints: ["Punto clave"]
            },
            questions: [
              {
                type: "mcq",
                difficulty: "easy",
                concept: "Fotosíntesis",
                questionText: "¿Qué convierte la luz solar?",
                options: ["Clorofila", "Agua", "Suelo", "Aire"],
                correctIndex: 0,
                explanation: "La clorofila absorbe la luz."
              }
            ]
          })
        }
      }
    ]
  });

  const result = await generateLearningContent(
    {
      content: "Photosynthesis converts sunlight into chemical energy in green plants.",
      apiKey: "sk-test-openai-key",
      provider: "openai",
      language: "es",
      numQuestions: 1
    },
    {
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(init.body);
        capturedPrompt = body.messages[1].content;
        return new Response(mockResponse, { status: 200 });
      }
    }
  );

  assert.equal(result.language, "es");
  assert.match(capturedPrompt, /in Spanish/i);
});
