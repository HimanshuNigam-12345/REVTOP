import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { optionalAuth } from "../middleware/auth.js";
import {
  ContentExtractionError,
  extractFromDocument,
  extractFromText,
  extractFromUrl
} from "../services/contentExtractor.js";
import {
  AI_PROVIDERS,
  DIFFICULTIES,
  QUESTION_TYPES,
  SUMMARY_LENGTHS,
  evaluateOpenAnswersWithAi,
  generateLearningContent,
  generateSummaryOnly
} from "../services/aiService.js";
import { logUsageEvent } from "../services/analyticsService.js";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (ext !== ".txt" && ext !== ".pdf") {
      return cb(
        new ContentExtractionError("Only .txt and .pdf files are supported.", 400)
      );
    }
    return cb(null, true);
  }
});

function parseQuestionTypesField(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return ["mcq"];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : ["mcq"];
      } catch {
        return ["mcq"];
      }
    }
    return trimmed
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return ["mcq"];
}

function parseBooleanField(val, fallback = true) {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    if (val.toLowerCase() === "false" || val === "0") return false;
    if (val.toLowerCase() === "true" || val === "1") return true;
  }
  return fallback;
}

const generateRequestSchema = z.object({
  inputType: z.enum(["text", "url", "document"]).default("text"),
  content: z.string().optional().default(""),
  questionTypes: z
    .preprocess(parseQuestionTypesField, z.array(z.enum(QUESTION_TYPES)).min(1))
    .default(["mcq"]),
  difficulty: z.enum(DIFFICULTIES).default("medium"),
  numQuestions: z.coerce.number().int().min(1).max(15).default(4),
  includeSummary: z
    .preprocess((v) => parseBooleanField(v, true), z.boolean())
    .default(true),
  summaryLength: z.enum(SUMMARY_LENGTHS).default("medium"),
  language: z.string().trim().min(2).max(20).optional().default("en"),
  templateId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().positive().optional()
  ),
  apiKey: z.string().trim().max(512).optional().default(""),
  provider: z.enum(AI_PROVIDERS).optional(),
  model: z.string().trim().max(120).optional().default(""),
  customBaseUrl: z.string().trim().max(500).optional().default("")
});

export function createGenerateRouter({
  extractUrlFn = extractFromUrl,
  generateFn = generateLearningContent,
  generateSummaryFn = generateSummaryOnly,
  evaluateFn = evaluateOpenAnswersWithAi,
  rateLimitMax = 30
} = {}) {
  const router = Router();

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: "Too many generation requests. Please try again later."
    }
  });

  router.post(
    "/",
    limiter,
    optionalAuth,
    upload.single("document"),
    async (req, res, next) => {
      try {
        const parsed = generateRequestSchema.safeParse({
          ...req.body,
          inputType: req.body?.inputType || (req.file ? "document" : "text")
        });

        if (!parsed.success) {
          return res.status(400).json({
            success: false,
            error:
              parsed.error.issues[0]?.message || "Invalid generation request.",
            details: parsed.error.issues
          });
        }

        const input = parsed.data;

        let extracted;
        if (input.inputType === "text") {
          extracted = extractFromText(input.content);
        } else if (input.inputType === "url") {
          if (!input.content) {
            throw new ContentExtractionError("Please provide a valid URL.", 400);
          }
          extracted = await extractUrlFn(input.content);
        } else {
          extracted = await extractFromDocument(req.file);
        }

        let templateText = "";
        if (input.templateId) {
          const template = await prisma.questionTemplate.findFirst({
            where: {
              id: input.templateId,
              OR: [{ userId: null }, ...(req.user ? [{ userId: req.user.id }] : [])]
            }
          });
          if (!template) {
            return res.status(404).json({
              success: false,
              error: "Selected template was not found."
            });
          }
          templateText = template.customTemplate || template.templateText;
        }

        const generated = await generateFn({
          content: extracted.text,
          questionTypes: input.questionTypes,
          difficulty: input.difficulty,
          numQuestions: input.numQuestions,
          includeSummary: input.includeSummary,
          summaryLength: input.summaryLength,
          language: input.language,
          templateText,
          apiKey: input.apiKey,
          provider: input.provider,
          model: input.model,
          customBaseUrl: input.customBaseUrl
        });

        await logUsageEvent({
          userId: req.user?.id ?? null,
          action: "generate",
          metadata: {
            inputType: extracted.inputType,
            difficulty: input.difficulty,
            questionTypes: input.questionTypes,
            includeSummary: input.includeSummary,
            summaryLength: input.summaryLength,
            count: generated.questions.length,
            provider: generated.provider
          }
        });

        return res.status(200).json({
          success: true,
          source: {
            inputType: extracted.inputType,
            title: extracted.title,
            charCount: extracted.text.length,
            extractedText: extracted.text
          },
          provider: generated.provider,
          summaryLength: generated.summaryLength || input.summaryLength,
          language: generated.language || input.language,
          summary: generated.summary,
          questions: generated.questions
        });
      } catch (error) {
        return next(error);
      }
    }
  );

  const summaryOnlySchema = z.object({
    content: z.string().min(20, "Study content must be at least 20 characters."),
    summaryLength: z.enum(SUMMARY_LENGTHS).default("medium"),
    language: z.string().trim().min(2).max(20).optional().default("en"),
    apiKey: z.string().trim().max(512).optional().default(""),
    provider: z.enum(AI_PROVIDERS).optional(),
    model: z.string().trim().max(120).optional().default(""),
    customBaseUrl: z.string().trim().max(500).optional().default("")
  });

  router.post("/summary", limiter, optionalAuth, async (req, res, next) => {
    try {
      const parsed = summaryOnlySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid summary request."
        });
      }

      const extracted = extractFromText(parsed.data.content);
      const result = await generateSummaryFn({
        content: extracted.text,
        summaryLength: parsed.data.summaryLength,
        language: parsed.data.language,
        apiKey: parsed.data.apiKey,
        provider: parsed.data.provider,
        model: parsed.data.model,
        customBaseUrl: parsed.data.customBaseUrl
      });

      return res.status(200).json({
        success: true,
        summary: result.summary,
        summaryLength: result.summaryLength,
        language: result.language || parsed.data.language,
        provider: result.provider
      });
    } catch (error) {
      return next(error);
    }
  });

  const evaluateSchema = z.object({
    items: z
      .array(
        z.object({
          index: z.number().int().min(0),
          type: z.enum(["short_answer", "long_answer"]),
          questionText: z.string().min(1),
          sampleAnswer: z.string().min(1),
          userAnswer: z.string()
        })
      )
      .min(1)
      .max(15),
    language: z.string().trim().min(2).max(20).optional().default("en"),
    apiKey: z.string().trim().max(512).optional().default(""),
    provider: z.enum(AI_PROVIDERS).optional(),
    model: z.string().trim().max(120).optional().default(""),
    customBaseUrl: z.string().trim().max(500).optional().default("")
  });

  router.post("/evaluate", limiter, optionalAuth, async (req, res, next) => {
    try {
      const parsed = evaluateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid evaluation request."
        });
      }

      try {
        const result = await evaluateFn(parsed.data);
        if (!result) {
          return res.status(200).json({
            success: true,
            provider: "local",
            evaluations: null
          });
        }
        return res.status(200).json({
          success: true,
          provider: result.provider,
          evaluations: result.evaluations
        });
      } catch {
        // Gracefully signal client to use local rubric grading if AI is busy
        return res.status(200).json({
          success: true,
          provider: "local-fallback",
          evaluations: null
        });
      }
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

export default createGenerateRouter();
