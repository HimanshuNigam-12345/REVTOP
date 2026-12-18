import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../server/app.js";
import { prisma } from "../server/db/prisma.js";

const app = createApp();
const runSuffix = Date.now();
const testUsername = `revuser_${runSuffix}`;
const testPassword = "SecretPassword123!";
let authToken = null;
let createdUserId = null;

test("POST /api/auth/register rejects invalid payloads with 400", async () => {
  const res = await request(app).post("/api/auth/register").send({
    username: "ab",
    password: "123"
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
  assert.ok(res.body.error);
});

test("POST /api/auth/register creates user, hashes password, returns JWT, and logs analytic", async () => {
  const res = await request(app).post("/api/auth/register").send({
    username: testUsername,
    password: testPassword,
    firstName: "Ada",
    lastName: "Lovelace"
  });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.ok(res.body.token);
  assert.equal(res.body.user.username, testUsername);
  assert.equal(res.body.user.firstName, "Ada");
  assert.equal(res.body.user.password, undefined);

  createdUserId = res.body.user.id;
  authToken = res.body.token;

  const dbUser = await prisma.userProfile.findUnique({
    where: { id: createdUserId }
  });
  assert.ok(dbUser);
  assert.notEqual(dbUser.password, testPassword);

  const regAnalytic = await prisma.usageAnalytic.findFirst({
    where: { userId: createdUserId, action: "register" }
  });
  assert.ok(regAnalytic);
});

test("POST /api/auth/register rejects duplicate username with 409", async () => {
  const res = await request(app).post("/api/auth/register").send({
    username: testUsername,
    password: testPassword
  });

  assert.equal(res.status, 409);
  assert.equal(res.body.success, false);
});

test("POST /api/auth/login rejects wrong password with 401", async () => {
  const res = await request(app).post("/api/auth/login").send({
    username: testUsername,
    password: "WrongPassword!"
  });

  assert.equal(res.status, 401);
  assert.equal(res.body.success, false);
});

test("POST /api/auth/login succeeds, returns sanitized user + token, and logs login analytic", async () => {
  const res = await request(app).post("/api/auth/login").send({
    username: testUsername,
    password: testPassword
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(res.body.token);
  assert.equal(res.body.user.username, testUsername);
  assert.equal(res.body.user.password, undefined);

  authToken = res.body.token;

  const loginAnalytic = await prisma.usageAnalytic.findFirst({
    where: { userId: createdUserId, action: "login" }
  });
  assert.ok(loginAnalytic);
});

test("GET /api/auth/me enforces 401 without token and returns user profile with valid token", async () => {
  const unauthRes = await request(app).get("/api/auth/me");
  assert.equal(unauthRes.status, 401);

  const badTokenRes = await request(app)
    .get("/api/auth/me")
    .set("Authorization", "Bearer invalid.jwt.token");
  assert.equal(badTokenRes.status, 401);

  const authRes = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${authToken}`);
  assert.equal(authRes.status, 200);
  assert.equal(authRes.body.success, true);
  assert.equal(authRes.body.user.username, testUsername);
  assert.equal(authRes.body.user.password, undefined);
  assert.equal(authRes.body.preferences.theme, "classic");
});

test("GET and PUT /api/preferences enforce auth, validate input, persist in PostgreSQL, and log analytic", async () => {
  const unauthGet = await request(app).get("/api/preferences");
  assert.equal(unauthGet.status, 401);

  const getDefault = await request(app)
    .get("/api/preferences")
    .set("Authorization", `Bearer ${authToken}`);
  assert.equal(getDefault.status, 200);
  assert.equal(getDefault.body.preferences.theme, "classic");
  assert.equal(getDefault.body.preferences.language, "en");
  assert.equal(getDefault.body.preferences.responseLanguage, "en");

  const invalidPut = await request(app)
    .put("/api/preferences")
    .set("Authorization", `Bearer ${authToken}`)
    .send({ theme: "neon-purple", language: "en" });
  assert.equal(invalidPut.status, 400);

  const putRes = await request(app)
    .put("/api/preferences")
    .set("Authorization", `Bearer ${authToken}`)
    .send({
      theme: "emerald_coral",
      language: "es",
      responseLanguage: "hi",
      ferrisDivisions: 6
    });
  assert.equal(putRes.status, 200);
  assert.equal(putRes.body.preferences.theme, "emerald_coral");
  assert.equal(putRes.body.preferences.language, "es");
  assert.equal(putRes.body.preferences.responseLanguage, "hi");
  assert.equal(putRes.body.preferences.ferrisDivisions, 6);

  const getUpdated = await request(app)
    .get("/api/preferences")
    .set("Authorization", `Bearer ${authToken}`);
  assert.equal(getUpdated.status, 200);
  assert.equal(getUpdated.body.preferences.theme, "emerald_coral");
  assert.equal(getUpdated.body.preferences.language, "es");
  assert.equal(getUpdated.body.preferences.responseLanguage, "hi");
  assert.equal(getUpdated.body.preferences.ferrisDivisions, 6);

  const prefAnalytic = await prisma.usageAnalytic.findFirst({
    where: { userId: createdUserId, action: "preferences_updated" }
  });
  assert.ok(prefAnalytic);
});

test.after(async () => {
  if (createdUserId) {
    await prisma.usageAnalytic.deleteMany({ where: { userId: createdUserId } });
    await prisma.userProfile.deleteMany({ where: { id: createdUserId } });
  }
  await prisma.$disconnect();
});
