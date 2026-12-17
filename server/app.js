import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import healthRouter from "./routes/health.js";
import authRouter from "./routes/auth.js";
import preferencesRouter from "./routes/preferences.js";
import generateRouter from "./routes/generate.js";
import questionsRouter from "./routes/questions.js";
import templatesRouter from "./routes/templates.js";
import analyticsRouter from "./routes/analytics.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultClientDist = path.resolve(__dirname, "../client/dist");

export function createApp({
  generateRoute = generateRouter,
  clientDistDir = defaultClientDist
} = {}) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true
    })
  );
  app.use(express.json({ limit: "2mb" }));

  app.use("/api/health", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/preferences", preferencesRouter);
  app.use("/api/generate", generateRoute);
  app.use("/api/questions", questionsRouter);
  app.use("/api/templates", templatesRouter);
  app.use("/api/analytics", analyticsRouter);

  // Unknown /api/* routes always return structured JSON 404
  app.use("/api", notFoundHandler);

  const indexHtmlPath = path.join(clientDistDir, "index.html");
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(clientDistDir));
    app.get("*", (_req, res) => {
      res.sendFile(indexHtmlPath);
    });
  } else {
    app.use(notFoundHandler);
  }

  app.use(errorHandler);

  return app;
}
