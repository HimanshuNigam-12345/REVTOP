import "./helpers/testEnv.js";
import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../server/app.js";
import { prisma } from "../server/db/prisma.js";

const app = createApp();
const suffix = Date.now();

let userA = null;
let tokenA = null;
let userB = null;
let tokenB = null;

let savedMcqId = null;
let savedSummaryId = null;
let customTemplateAId = null;
let defaultTemplateId = null;

test("Phase 4 endpoints enforce 401 when unauthenticated", async () => {
  assert.equal((await request(app).get("/api/questions")).status, 401);
  assert.equal((await request(app).post("/api/questions").send({})).status, 401);
  assert.equal((await request(app).get("/api/templates")).status, 401);
  assert.equal((await request(app).post("/api/templates").send({})).status, 401);
  assert.equal((await request(app).get("/api/analytics")).status, 401);
});

test("Setup two isolated test users (User A and User B)", async () => {
  const resA = await request(app).post("/api/auth/register").send({
    username: `phase4_a_${suffix}`,
    password: "Password123!"
  });
  assert.equal(resA.status, 201);
  userA = resA.body.user;
  tokenA = resA.body.token;

  const resB = await request(app).post("/api/auth/register").send({
    username: `phase4_b_${suffix}`,
    password: "Password123!"
  });
  assert.equal(resB.status, 201);
  userB = resB.body.user;
  tokenB = resB.body.token;
});

test("POST and GET /api/questions support saving MCQs, summaries, batch items, and filtering", async () => {
  const saveMcq = await request(app)
    .post("/api/questions")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({
      questionType: "mcq",
      difficulty: "hard",
      inputType: "text",
      sourceTitle: "PostgreSQL Indexing",
      concept: "Database Indexing",
      questionText: "Which index type is optimal for JSONB containment queries?",
      payload: {
        options: ["GIN", "Hash", "BRIN", "B-Tree"],
        correctIndex: 0,
        explanation: "GIN indexes efficiently index composite values inside JSONB."
      }
    });

  assert.equal(saveMcq.status, 201);
  assert.equal(saveMcq.body.item.questionType, "mcq");
  assert.equal(saveMcq.body.item.concept, "Database Indexing");
  savedMcqId = saveMcq.body.item.id;

  const saveSummary = await request(app)
    .post("/api/questions")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({
      questionType: "summary",
      difficulty: "medium",
      inputType: "url",
      sourceTitle: "React Fiber",
      concept: "React Rendering",
      questionText: "React Fiber enables incremental rendering of component trees.",
      payload: {
        overview: "React Fiber enables incremental rendering.",
        keyPoints: ["Interruptible work units", "Priority scheduling"]
      }
    });

  assert.equal(saveSummary.status, 201);
  savedSummaryId = saveSummary.body.item.id;

  const batchSave = await request(app)
    .post("/api/questions")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({
      items: [
        {
          questionType: "true_false",
          difficulty: "easy",
          inputType: "text",
          sourceTitle: "HTTP Basics",
          concept: "HTTP Protocol",
          questionText: "True or False: HTTP is stateless by default.",
          payload: { answer: true }
        }
      ]
    });
  assert.equal(batchSave.status, 201);
  assert.equal(batchSave.body.items.length, 1);

  const filterType = await request(app)
    .get("/api/questions?type=summary")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(filterType.status, 200);
  assert.equal(filterType.body.total, 1);
  assert.equal(filterType.body.items[0].id, savedSummaryId);
  assert.ok(filterType.body.concepts.includes("Database Indexing"));
  assert.ok(filterType.body.concepts.includes("React Rendering"));

  const filterConcept = await request(app)
    .get("/api/questions?concept=React%20Rendering")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(filterConcept.status, 200);
  assert.equal(filterConcept.body.total, 1);
  assert.equal(filterConcept.body.items[0].id, savedSummaryId);

  const filterSource = await request(app)
    .get("/api/questions?source=React%20Fiber&inputType=url")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(filterSource.status, 200);
  assert.equal(filterSource.body.total, 1);
  assert.equal(filterSource.body.items[0].id, savedSummaryId);
  assert.ok(filterSource.body.sources.some((s) => s.title === "React Fiber" && s.inputType === "url"));

  const filterSearch = await request(app)
    .get("/api/questions?difficulty=hard&q=JSONB")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(filterSearch.status, 200);
  assert.equal(filterSearch.body.total, 1);
  assert.equal(filterSearch.body.items[0].id, savedMcqId);
});

test("Cross-user isolation and 404 handling on /api/questions", async () => {
  const listB = await request(app)
    .get("/api/questions")
    .set("Authorization", `Bearer ${tokenB}`);
  assert.equal(listB.status, 200);
  assert.equal(listB.body.total, 0);

  const deleteOther = await request(app)
    .delete(`/api/questions/${savedMcqId}`)
    .set("Authorization", `Bearer ${tokenB}`);
  assert.equal(deleteOther.status, 404);

  const badId = await request(app)
    .delete("/api/questions/not-a-number")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(badId.status, 400);

  const missing = await request(app)
    .delete("/api/questions/99999999")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(missing.status, 404);

  const deleteOwn = await request(app)
    .delete(`/api/questions/${savedMcqId}`)
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(deleteOwn.status, 200);
  assert.equal(deleteOwn.body.deletedId, savedMcqId);
});

test("GET, POST, DELETE /api/templates enforce ownership and provide defaults", async () => {
  const getDefaults = await request(app)
    .get("/api/templates")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(getDefaults.status, 200);
  assert.ok(getDefaults.body.templates.length >= 3);
  const firstDefault = getDefaults.body.templates.find((t) => t.isDefault);
  assert.ok(firstDefault);
  defaultTemplateId = firstDefault.id;

  const createRes = await request(app)
    .post("/api/templates")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({
      templateName: "Code Interview Drill",
      templateText: "Focus on edge cases, complexity, and trade-offs."
    });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.template.isDefault, false);
  customTemplateAId = createRes.body.template.id;

  // User B should not see User A's custom template
  const listB = await request(app)
    .get("/api/templates")
    .set("Authorization", `Bearer ${tokenB}`);
  assert.equal(listB.status, 200);
  assert.equal(
    listB.body.templates.some((t) => t.id === customTemplateAId),
    false
  );

  // User B cannot delete User A's custom template
  const deleteByB = await request(app)
    .delete(`/api/templates/${customTemplateAId}`)
    .set("Authorization", `Bearer ${tokenB}`);
  assert.equal(deleteByB.status, 404);

  // Nobody can delete built-in default templates
  const deleteDefault = await request(app)
    .delete(`/api/templates/${defaultTemplateId}`)
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(deleteDefault.status, 404);
});

test("Authenticated /api/generate uses custom template and /api/analytics aggregates accurate counts", async () => {
  const genRes = await request(app)
    .post("/api/generate")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({
      inputType: "text",
      content:
        "Binary search halves the search interval in a sorted array on every comparison, achieving O(log n) lookup time.",
      questionTypes: ["matching"],
      numQuestions: 1,
      templateId: customTemplateAId
    });
  assert.equal(genRes.status, 200);
  assert.match(genRes.body.questions[0].questionText, /custom template applied/);

  const analyticsRes = await request(app)
    .get("/api/analytics")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(analyticsRes.status, 200);
  const { analytics } = analyticsRes.body;
  assert.equal(analytics.totalGenerations, 1);
  assert.equal(analytics.savedItemsCount, 2); // summary + true_false remaining after deleting MCQ
  assert.equal(analytics.customTemplatesCount, 1);
  assert.equal(analytics.savedBreakdown.summary, 1);
  assert.equal(analytics.savedBreakdown.true_false, 1);
  assert.ok(analytics.recentActions.length > 0);

  // Cleanly delete User A's custom template as User A
  const delTpl = await request(app)
    .delete(`/api/templates/${customTemplateAId}`)
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(delTpl.status, 200);
});

test.after(async () => {
  const userIds = [userA?.id, userB?.id].filter(Boolean);
  if (userIds.length > 0) {
    await prisma.usageAnalytic.deleteMany({
      where: { userId: { in: userIds } }
    });
    await prisma.userProfile.deleteMany({
      where: { id: { in: userIds } }
    });
  }
  await prisma.$disconnect();
});
