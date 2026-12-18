import "../helpers/testEnv.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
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

async function launchBrowser() {
  for (const channel of ["chrome", "msedge"]) {
    try {
      return await chromium.launch({ channel, headless: true });
    } catch {
      // try next installed browser
    }
  }
  throw new Error("Could not launch local Chrome or Edge via playwright-core.");
}

test(
  "Production build: Express serves client/dist SPA alongside /api/* routes",
  { timeout: 45000 },
  async (t) => {
    const distIndex = path.resolve("client/dist/index.html");
    assert.equal(
      fs.existsSync(distIndex),
      true,
      "client/dist/index.html must exist (run npm run build first)"
    );

    const app = createApp();
    const port = await getFreePort();
    const server = await new Promise((resolve) => {
      const s = app.listen(port, "127.0.0.1", () => resolve(s));
    });

    let browser;
    t.after(async () => {
      if (browser) await browser.close().catch(() => {});
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
      await prisma.usageAnalytic.deleteMany({
        where: { action: "generate", userId: null }
      });
      await prisma.$disconnect();
    });

    const baseUrl = `http://127.0.0.1:${port}`;

    // Verify unknown /api/* route returns 404 JSON rather than SPA HTML
    const api404 = await fetch(`${baseUrl}/api/unknown-endpoint`);
    assert.equal(api404.status, 404);
    const api404Body = await api404.json();
    assert.equal(api404Body.success, false);

    // Verify static asset from client/dist
    const logoRes = await fetch(`${baseUrl}/RevLogo.png`);
    assert.equal(logoRes.status, 200);

    // Verify full SPA renders and talks to /api/* in real headless Chrome
    browser = await launchBrowser();
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 }
    });

    const consoleErrors = [];
    const pageErrors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page
      .getByRole("heading", { name: /Turn study material into focused revision/i })
      .waitFor();
    await page.goto(`${baseUrl}/app`, { waitUntil: "networkidle" });
    await page.getByText("API: ok").waitFor();

    await page
      .getByLabel("Study Content")
      .fill(
        "Node.js and Express serve compiled React bundles while connecting to PostgreSQL via Prisma."
      );
    await page.getByLabel("Question Count").fill("2");
    await page.getByRole("button", { name: /Generate Questions/i }).click();

    await page.getByRole("heading", { name: "Topic Summary" }).waitFor();
    await page.getByRole("button", { name: /Start Practice Quiz/i }).click();
    await page.getByRole("heading", { name: /Generated Questions \(2\)/i }).waitFor();

    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(pageErrors, []);
  }
);
