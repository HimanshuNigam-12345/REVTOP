import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { logUsageEvent } from "../services/analyticsService.js";
import { DIFFICULTIES, QUESTION_TYPES } from "../services/aiService.js";

const router = Router();

const SAVABLE_TYPES = [...QUESTION_TYPES, "summary"];
const INPUT_TYPES = ["text", "url", "document"];

const singleQuestionSchema = z.object({
  questionType: z.enum(SAVABLE_TYPES).default("mcq"),
  difficulty: z.enum(DIFFICULTIES).default("medium"),
  inputType: z.enum(INPUT_TYPES).default("text"),
  sourceTitle: z.string().trim().max(255).optional().nullable(),
  concept: z.string().trim().max(120).optional().nullable(),
  questionText: z.string().trim().min(3, "Question or summary text is required."),
  payload: z.any().optional().nullable()
});

const batchQuestionSchema = z.object({
  items: z.array(singleQuestionSchema).min(1).max(25)
});

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const {
      type,
      difficulty,
      concept,
      source,
      sourceTitle,
      inputType,
      q,
      search
    } = req.query;
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const keyword = (q || search || "").toString().trim();
    const conceptFilter = (concept || "").toString().trim();
    const sourceFilter = (sourceTitle || source || "").toString().trim();
    const inputTypeFilter = (inputType || "").toString().trim();

    const where = {
      userId: req.user.id,
      ...(type && SAVABLE_TYPES.includes(String(type))
        ? { questionType: String(type) }
        : {}),
      ...(difficulty && DIFFICULTIES.includes(String(difficulty))
        ? { difficulty: String(difficulty) }
        : {}),
      ...(inputTypeFilter && INPUT_TYPES.includes(inputTypeFilter)
        ? { inputType: inputTypeFilter }
        : {}),
      ...(conceptFilter
        ? { concept: { equals: conceptFilter, mode: "insensitive" } }
        : {}),
      ...(sourceFilter
        ? { sourceTitle: { equals: sourceFilter, mode: "insensitive" } }
        : {}),
      ...(keyword
        ? {
            OR: [
              { questionText: { contains: keyword, mode: "insensitive" } },
              { sourceTitle: { contains: keyword, mode: "insensitive" } },
              { concept: { contains: keyword, mode: "insensitive" } }
            ]
          }
        : {})
    };

    const [total, items, distinctConcepts, distinctSources] = await Promise.all([
      prisma.generatedQuestion.count({ where }),
      prisma.generatedQuestion.findMany({
        where,
        orderBy: [{ generatedDate: "desc" }, { id: "desc" }],
        take: limit,
        skip: offset
      }),
      prisma.generatedQuestion.findMany({
        where: { userId: req.user.id, concept: { not: null } },
        distinct: ["concept"],
        select: { concept: true },
        orderBy: { concept: "asc" }
      }),
      prisma.generatedQuestion.findMany({
        where: { userId: req.user.id, sourceTitle: { not: null } },
        distinct: ["sourceTitle"],
        select: { sourceTitle: true, inputType: true },
        orderBy: { sourceTitle: "asc" }
      })
    ]);

    const concepts = distinctConcepts
      .map((row) => row.concept)
      .filter((c) => c && c.trim().length > 0);

    const sources = distinctSources
      .filter((row) => row.sourceTitle && row.sourceTitle.trim().length > 0)
      .map((row) => ({
        title: row.sourceTitle,
        inputType: row.inputType
      }));

    return res.status(200).json({
      success: true,
      total,
      concepts,
      sources,
      items
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    if (Array.isArray(req.body?.items)) {
      const parsedBatch = batchQuestionSchema.safeParse(req.body);
      if (!parsedBatch.success) {
        return res.status(400).json({
          success: false,
          error:
            parsedBatch.error.issues[0]?.message || "Invalid question items."
        });
      }

      const createdItems = await prisma.$transaction(
        parsedBatch.data.items.map((item) =>
          prisma.generatedQuestion.create({
            data: {
              userId: req.user.id,
              questionType: item.questionType,
              difficulty: item.difficulty,
              inputType: item.inputType,
              sourceTitle: item.sourceTitle || null,
              concept: item.concept || item.payload?.concept || null,
              questionText: item.questionText,
              payload: item.payload ?? null
            }
          })
        )
      );

      await logUsageEvent({
        userId: req.user.id,
        action: "save_question",
        metadata: { count: createdItems.length }
      });

      return res.status(201).json({
        success: true,
        message: `${createdItems.length} item(s) saved successfully.`,
        items: createdItems
      });
    }

    const parsedSingle = singleQuestionSchema.safeParse(req.body);
    if (!parsedSingle.success) {
      return res.status(400).json({
        success: false,
        error:
          parsedSingle.error.issues[0]?.message || "Invalid question payload."
      });
    }

    const data = parsedSingle.data;
    const item = await prisma.generatedQuestion.create({
      data: {
        userId: req.user.id,
        questionType: data.questionType,
        difficulty: data.difficulty,
        inputType: data.inputType,
        sourceTitle: data.sourceTitle || null,
        concept: data.concept || data.payload?.concept || null,
        questionText: data.questionText,
        payload: data.payload ?? null
      }
    });

    await logUsageEvent({
      userId: req.user.id,
      action: data.questionType === "summary" ? "save_summary" : "save_question",
      metadata: { questionId: item.id, questionType: item.questionType }
    });

    return res.status(201).json({
      success: true,
      message: "Saved successfully.",
      item
    });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        error: "Invalid question ID."
      });
    }

    const existing = await prisma.generatedQuestion.findFirst({
      where: { id, userId: req.user.id }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        error: "Saved item not found."
      });
    }

    await prisma.generatedQuestion.delete({ where: { id } });

    await logUsageEvent({
      userId: req.user.id,
      action: "delete_question",
      metadata: { questionId: id }
    });

    return res.status(200).json({
      success: true,
      message: "Question removed successfully.",
      deletedId: id
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
