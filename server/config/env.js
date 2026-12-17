import dotenv from "dotenv";

dotenv.config();

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || "development",
  databaseUrl:
    process.env.DATABASE_URL ||
    "postgresql://revtop:revtop@localhost:5432/revdb?schema=public",
  jwtSecret: process.env.JWT_SECRET || "revtop-dev-secret-change-in-prod",
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  aiProvider: process.env.AI_PROVIDER || "gemini",
  aiApiKey: process.env.AI_API_KEY || "",
  aiModel: process.env.AI_MODEL || "",
  aiCustomBaseUrl: process.env.AI_CUSTOM_BASE_URL || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash"
};
