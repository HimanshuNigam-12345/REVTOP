import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../server/app.js";
import { prisma } from "../server/db/prisma.js";

const app = createApp();

test("GET /api/health returns 200 and confirms PostgreSQL connectivity", async () => {
  const res = await request(app).get("/api/health");
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.status, "ok");
  assert.equal(res.body.database, "connected");
  assert.ok(res.body.timestamp);
});

test("Prisma schema tables exist and are queryable", async () => {
  const [users, questions, templates, preferences, analytics] = await Promise.all([
    prisma.userProfile.count(),
    prisma.generatedQuestion.count(),
    prisma.questionTemplate.count(),
    prisma.userPreference.count(),
    prisma.usageAnalytic.count()
  ]);

  assert.equal(typeof users, "number");
  assert.equal(typeof questions, "number");
  assert.equal(typeof templates, "number");
  assert.equal(typeof preferences, "number");
  assert.equal(typeof analytics, "number");
});

test("Unknown API route returns 404 JSON error", async () => {
  const res = await request(app).get("/api/does-not-exist");
  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
  assert.match(res.body.error, /Route not found/);
});

test.after(async () => {
  await prisma.$disconnect();
});
