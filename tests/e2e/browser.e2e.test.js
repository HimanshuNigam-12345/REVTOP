import "../helpers/testEnv.js";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { chromium } from "playwright-core";
import { createApp } from "../../server/app.js";
import { prisma } from "../../server/db/prisma.js";

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on("error", reject);
  });
}

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function launchBrowser() {
  for (const channel of ["chrome", "msedge"]) {
    try {
      return await chromium.launch({ channel, headless: true });
    } catch {
      // try next installed browser channel
    }
  }
  throw new Error("Could not launch local Chrome or Edge via playwright-core.");
}

test(
  "E2E Browser: REVTOP React UI connects cleanly to Express + PostgreSQL across all workflows",
  { timeout: 90000 },
  async (t) => {
    const app = createApp();
    const apiPort = await getFreePort();
    const vitePort = await getFreePort();
    const username = `e2e_user_${Date.now()}`;
    let createdUserId = null;

    const apiServer = await new Promise((resolve) => {
      const s = app.listen(apiPort, "127.0.0.1", () => resolve(s));
    });

    const viteProcess = spawn(
      process.execPath,
      [
        path.resolve("client/node_modules/vite/bin/vite.js"),
        "--port",
        String(vitePort),
        "--strictPort"
      ],
      {
        cwd: path.resolve("client"),
        env: {
          ...process.env,
          VITE_API_TARGET: `http://127.0.0.1:${apiPort}`
        },
        stdio: "ignore"
      }
    );

    let browser;
    t.after(async () => {
      if (browser) await browser.close().catch(() => {});
      try {
        viteProcess.kill("SIGKILL");
      } catch {
        // ignore
      }
      apiServer.closeAllConnections?.();
      await new Promise((resolve) => apiServer.close(resolve));
      if (createdUserId) {
        await prisma.usageAnalytic.deleteMany({
          where: { userId: createdUserId }
        });
        await prisma.userProfile.deleteMany({ where: { id: createdUserId } });
      }
      await prisma.$disconnect();
    });

    const baseUrl = `http://localhost:${vitePort}`;
    await waitForHttp(`${baseUrl}/api/health`);

    browser = await launchBrowser();
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 }
    });
    const page = await context.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    const failedResponses = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });
    page.on("response", (res) => {
      if (res.status() >= 400) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Load app and verify REVTOP wordmark (without redundant logo image) and live health
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: /Turn study material into focused revision/i }).waitFor();
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByRole("dialog", { name: "Login to REVTOP" }).waitFor();
    await page.getByRole("button", { name: "Close" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.getByRole("button", { name: "Scroll to top" }).waitFor();
    await page.getByRole("button", { name: "Scroll to top" }).click();
    await page.waitForFunction(() => window.scrollY === 0);
    const landingHasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    assert.equal(
      landingHasOverflow,
      false,
      "Landing page should not overflow horizontally on mobile"
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    await page
      .locator(".landing-hero")
      .getByRole("link", { name: /Start studying/i })
      .click();
    await page.getByText("API: ok").waitFor();
    await page.getByRole("link", { name: "REVTOP home" }).click();
    await page.getByRole("heading", { name: /Turn study material into focused revision/i }).waitFor();
    await page
      .locator(".landing-hero")
      .getByRole("link", { name: /Start studying/i })
      .click();
    await page.getByText("API: ok").waitFor();

    const headerBrandState = await page.evaluate(() => ({
      hasLogoImg: Boolean(document.querySelector("img.revtop-logo")),
      hasWordmarkSvg: Boolean(document.querySelector("svg.brand-v-svg"))
    }));
    assert.equal(headerBrandState.hasLogoImg, false, "Header logo image should be removed");
    assert.equal(headerBrandState.hasWordmarkSvg, true, "REVTOP wordmark SVG V should render");

    // 2. Register a new user and verify persistent JWT session across reload
    await page.getByRole("button", { name: /Sign In \/ Register/i }).click();
    await page.getByRole("button", { name: /Need an account\? Register/i }).click();
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Password").fill("Password123!");
    await page.getByLabel("First Name").fill("Ada");
    await page.getByRole("button", { name: /Create Account/i }).click();

    await page.getByTestId("logged-in-user").waitFor();
    assert.equal(
      await page.getByTestId("logged-in-user").textContent(),
      `@${username}`
    );

    const dbUser = await prisma.userProfile.findUnique({ where: { username } });
    assert.ok(dbUser);
    createdUserId = dbUser.id;

    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("logged-in-user").waitFor();
    await page.getByRole("link", { name: "REVTOP home" }).click();
    await page.locator(".landing-user-pill").waitFor();
    assert.equal(
      await page.locator(".landing-user-pill").textContent(),
      `@${username}`
    );
    await page.getByRole("link", { name: /Open REVTOP/i }).click();
    await page.getByTestId("logged-in-user").waitFor();

    // 3. Switch input modes and generate MCQs + Summary
    await page.getByLabel("Input Source").selectOption("url");
    await page.getByLabel("Article URL").waitFor();
    await page.getByLabel("Input Source").selectOption("document");
    await page.getByLabel("Upload Document (.txt or .pdf)").waitFor();
    await page.getByLabel("Input Source").selectOption("text");

    await page
      .getByLabel("Study Content")
      .fill(
        "PostgreSQL supports ACID transactions, relational foreign keys, and JSONB indexing for hybrid document storage. Express middleware handles HTTP requests sequentially."
      );
    await page.getByLabel("Question Count").fill("2");
    await page.getByRole("button", { name: /Generate Questions/i }).click();

    await page.getByRole("heading", { name: "Topic Summary" }).waitFor();

    // Switch summary length dynamically on Summary page, save it, then go to Practice Quiz page
    await page.getByRole("button", { name: "Detailed" }).click();
    await page.getByText("detailed", { exact: true }).waitFor();

    await page.getByRole("button", { name: /Save Summary/i }).click();
    await page.getByText(/Summary saved to your study library/i).waitFor();

    await page.getByRole("button", { name: /Start Practice Quiz/i }).click();
    await page.getByRole("heading", { name: /Generated Questions \(2\)/i }).waitFor();

    // 4. Interactive MCQ quiz grading (via bottom Check Answers button) and saving
    const firstOption = page.locator(".mcq-option").first();
    await firstOption.click();
    await page.getByTestId("check-answers-bottom").click();
    const scoreText = await page.getByTestId("quiz-score").textContent();
    assert.match(scoreText, /Quiz Score: \d+ \/ 2/);

    await page.getByRole("button", { name: /Save All Questions/i }).first().click();
    await page.getByText(/item\(s\) saved successfully/i).waitFor();

    // 5. Saved Library concept/type filters & delete
    await page.getByRole("button", { name: "Saved Library" }).click();
    await page
      .getByRole("heading", { name: /Saved Questions & Summaries \(3\)/i })
      .waitFor();

    const conceptOptions = await page
      .locator("#lib-concept option")
      .allTextContents();
    assert.ok(
      conceptOptions.length >= 2,
      "Expected at least one saved concept option in Filter by Concept"
    );
    const sourceOptions = await page
      .locator("#lib-source option")
      .allTextContents();
    assert.ok(
      sourceOptions.length >= 2,
      "Expected at least one saved source option in Filter by Source Used"
    );

    await page.getByLabel("Filter by Type").selectOption("summary");
    await page
      .getByRole("heading", { name: /Saved Questions & Summaries \(1\)/i })
      .waitFor();

    await page.getByRole("button", { name: "Delete" }).first().click();
    await page
      .getByRole("heading", { name: /Saved Questions & Summaries \(0\)/i })
      .waitFor();

    // 6. Custom Template create & delete
    await page.getByRole("button", { name: "Templates" }).click();
    await page.getByLabel("Template Name").fill("E2E Drill Template");
    await page
      .getByLabel("Prompt Instructions")
      .fill("Focus on conceptual reasoning and edge cases.");
    await page.getByRole("button", { name: "Save Template" }).click();
    await page.getByText("E2E Drill Template").waitFor();

    await page.getByRole("button", { name: "Delete" }).first().click();
    await page.waitForFunction(
      () => !document.body.innerText.includes("E2E Drill Template")
    );

    // 7. Preferences polarity theme & Ferris wheel divisions persistence + Analytics stats
    await page.getByRole("button", { name: "Preferences & Stats" }).click();
    await page.getByTestId("theme-card-emerald_coral").click();
    await page.getByLabel(/Ferris Wheel Divisions/i).fill("6");
    await page.getByRole("button", { name: "Update Preferences" }).click();
    await page.getByText(/Preferences updated successfully/i).waitFor();
    await page.waitForFunction(
      () =>
        document.body.getAttribute("data-theme") === "emerald_coral" &&
        document
          .querySelector('[data-testid="ferris-backdrop"]')
          ?.getAttribute("data-divisions") === "6"
    );

    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(
      () =>
        document.body.getAttribute("data-theme") === "emerald_coral" &&
        document
          .querySelector('[data-testid="ferris-backdrop"]')
          ?.getAttribute("data-divisions") === "6"
    );
    await page.getByRole("button", { name: "Preferences & Stats" }).click();

    const statsValues = await page.locator(".stat-value").allTextContents();
    assert.equal(statsValues[0], "1"); // 1 AI generation
    assert.equal(statsValues[1], "2"); // 2 saved questions remaining

    // 8. Mobile viewport responsiveness check (390px)
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    assert.equal(
      hasOverflow,
      false,
      "Mobile viewport should not overflow horizontally"
    );

    assert.deepEqual(consoleErrors, [], "Expected zero browser console errors");
    assert.deepEqual(pageErrors, [], "Expected zero uncaught page errors");
    assert.deepEqual(
      failedResponses,
      [],
      "Expected zero >=400 HTTP responses during E2E flow"
    );
  }
);
