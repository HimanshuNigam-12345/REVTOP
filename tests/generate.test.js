import "./helpers/testEnv.js";
import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../server/app.js";
import { createGenerateRouter } from "../server/routes/generate.js";
import { generateLearningContent } from "../server/services/aiService.js";
import { extractFromUrl } from "../server/services/contentExtractor.js";
import { prisma } from "../server/db/prisma.js";
import { buildMinimalPdfBuffer } from "./helpers/pdfFixture.js";

const mockPublicFetch = async (url) => {
  if (url.includes("generativelanguage.googleapis.com")) {
    return new Response("Unauthorized", { status: 401 });
  }
  return new Response(
    `<html><head><title>SQL Indexing</title></head><body><main><p>Database indexes speed up data retrieval operations on a database table at the cost of additional writes and storage space.</p></main></body></html>`,
    { status: 200, headers: { "content-type": "text/html" } }
  );
};

const app = createApp({
  generateRoute: createGenerateRouter({
    extractUrlFn: (url) =>
      extractFromUrl(url, {
        dnsLookup: async () => [{ address: "93.184.216.34", family: 4 }],
        fetchImpl: mockPublicFetch
      }),
    generateFn: (opts) => generateLearningContent(opts, { fetchImpl: mockPublicFetch })
  })
});

const createdAnalyticIds = [];

test("POST /api/generate generates MCQs and summary from text input and logs analytic", async () => {
  const before = new Date();
  const res = await request(app).post("/api/generate").send({
    inputType: "text",
    content:
      "React uses a virtual DOM to update user interfaces efficiently. Components manage local state with hooks like useState and useEffect. Unidirectional data flow keeps state predictable.",
    questionTypes: ["mcq", "true_false"],
    difficulty: "medium",
    numQuestions: 4,
    includeSummary: true
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.source.inputType, "text");
  assert.equal(res.body.provider, "local");
  assert.ok(res.body.summary);
  assert.ok(Array.isArray(res.body.summary.keyPoints));
  assert.equal(res.body.questions.length, 4);
  assert.equal(res.body.questions[0].type, "mcq");
  assert.equal(res.body.questions[0].options.length, 4);

  const analytic = await prisma.usageAnalytic.findFirst({
    where: { action: "generate", timestamp: { gte: before } },
    orderBy: { timestamp: "desc" }
  });
  assert.ok(analytic);
  createdAnalyticIds.push(analytic.id);
});

test("POST /api/generate supports includeSummary=false", async () => {
  const res = await request(app).post("/api/generate").send({
    inputType: "text",
    content:
      "PostgreSQL is an advanced open-source relational database supporting ACID transactions and JSONB documents.",
    questionTypes: ["mcq"],
    difficulty: "easy",
    numQuestions: 2,
    includeSummary: false
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.summary, null);
  assert.equal(res.body.questions.length, 2);
});

test("POST /api/generate handles url input and blocks SSRF targets", async () => {
  const blocked = await request(app).post("/api/generate").send({
    inputType: "url",
    content: "http://127.0.0.1:5000/api/health"
  });
  assert.equal(blocked.status, 400);
  assert.equal(blocked.body.success, false);

  const allowed = await request(app).post("/api/generate").send({
    inputType: "url",
    content: "https://example.com/sql-indexing",
    questionTypes: ["mcq"],
    numQuestions: 2
  });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.body.source.inputType, "url");
  assert.equal(allowed.body.source.title, "SQL Indexing");
  assert.equal(allowed.body.questions.length, 2);
});

test("POST /api/generate processes .txt and .pdf document uploads and rejects unsupported files", async () => {
  const txtRes = await request(app)
    .post("/api/generate")
    .field("inputType", "document")
    .field("questionTypes", JSON.stringify(["mcq", "short_answer"]))
    .field("difficulty", "hard")
    .field("numQuestions", "2")
    .attach(
      "document",
      Buffer.from(
        "Node.js executes JavaScript code outside a web browser using an event-driven non-blocking I/O model.",
        "utf8"
      ),
      "nodejs.txt"
    );

  assert.equal(txtRes.status, 200);
  assert.equal(txtRes.body.source.inputType, "document");
  assert.equal(txtRes.body.source.title, "nodejs.txt");
  assert.equal(txtRes.body.questions.length, 2);

  const pdfBuffer = buildMinimalPdfBuffer(
    "Express middleware functions have access to the request object, response object, and next function."
  );
  const pdfRes = await request(app)
    .post("/api/generate")
    .field("inputType", "document")
    .field("questionTypes", "mcq")
    .field("numQuestions", "2")
    .attach("document", pdfBuffer, "express.pdf");

  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.body.source.title, "express.pdf");
  assert.equal(pdfRes.body.questions.length, 2);

  const badExtRes = await request(app)
    .post("/api/generate")
    .field("inputType", "document")
    .attach("document", Buffer.from("invalid binary"), "script.sh");
  assert.equal(badExtRes.status, 400);
  assert.equal(badExtRes.body.success, false);
});

test("POST /api/generate returns 502 on upstream AI API failure and 429 when rate limit exceeded", async () => {
  const upstreamErr = await request(app).post("/api/generate").send({
    inputType: "text",
    content: "Testing upstream AI failure handling with an explicit API key.",
    apiKey: "invalid-user-key"
  });
  assert.equal(upstreamErr.status, 502);
  assert.equal(upstreamErr.body.success, false);

  const limitedApp = createApp({
    generateRoute: createGenerateRouter({ rateLimitMax: 2 })
  });
  const payload = {
    inputType: "text",
    content: "Rate limiter verification text for REVTOP learning assistant.",
    numQuestions: 1
  };
  assert.equal((await request(limitedApp).post("/api/generate").send(payload)).status, 200);
  assert.equal((await request(limitedApp).post("/api/generate").send(payload)).status, 200);
  const third = await request(limitedApp).post("/api/generate").send(payload);
  assert.equal(third.status, 429);
  assert.equal(third.body.success, false);
});

test("POST /api/generate/summary changes summary length and /api/generate/evaluate grades open answers", async () => {
  const studyText =
    "Sentence one introduces HTTP transport. Sentence two explains stateless requests. Sentence three describes status codes. Sentence four covers caching headers. Sentence five outlines TLS encryption.";

  const shortRes = await request(app).post("/api/generate/summary").send({
    content: studyText,
    summaryLength: "short"
  });
  assert.equal(shortRes.status, 200);
  assert.equal(shortRes.body.summaryLength, "short");

  const detailedRes = await request(app).post("/api/generate/summary").send({
    content: studyText,
    summaryLength: "detailed"
  });
  assert.equal(detailedRes.status, 200);
  assert.equal(detailedRes.body.summaryLength, "detailed");
  assert.ok(
    detailedRes.body.summary.keyPoints.length > shortRes.body.summary.keyPoints.length
  );

  const evalRes = await request(app).post("/api/generate/evaluate").send({
    items: [
      {
        index: 0,
        type: "short_answer",
        questionText: "What does HTTP stand for?",
        sampleAnswer: "Hypertext Transfer Protocol used for web communication.",
        userAnswer: "Hypertext Transfer Protocol"
      }
    ]
  });
  assert.equal(evalRes.status, 200);
  assert.equal(evalRes.body.success, true);
});

test.after(async () => {
  await prisma.usageAnalytic.deleteMany({
    where: {
      action: "generate",
      userId: null
    }
  });
  await prisma.$disconnect();
});
