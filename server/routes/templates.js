import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { logUsageEvent } from "../services/analyticsService.js";

const router = Router();

const DEFAULT_TEMPLATES = [
  {
    templateName: "Exam-Ready Recall",
    templateText:
      "Focus on high-yield definitions, cause-and-effect relationships, and plausible distractors suitable for exam practice."
  },
  {
    templateName: "Concept Deep-Dive",
    templateText:
      "Emphasize conceptual understanding, why mechanisms work, and practical real-world scenarios rather than rote memorization."
  },
  {
    templateName: "Quick Revision Cheat-Sheet",
    templateText:
      "Keep questions crisp and focus the summary on concise bullet points for fast last-minute revision."
  }
];

async function ensureDefaultTemplates() {
  const count = await prisma.questionTemplate.count({
    where: { userId: null }
  });
  if (count === 0) {
    await prisma.questionTemplate.createMany({
      data: DEFAULT_TEMPLATES.map((tpl) => ({
        userId: null,
        templateName: tpl.templateName,
        templateText: tpl.templateText,
        customTemplate: tpl.templateText
      }))
    });
  }
}

const createTemplateSchema = z.object({
  templateName: z
    .string()
    .trim()
    .min(2, "Template name must be at least 2 characters.")
    .max(100, "Template name must be at most 100 characters."),
  templateText: z
    .string()
    .trim()
    .min(5, "Template instructions must be at least 5 characters.")
    .max(2000),
  customTemplate: z.string().trim().max(2000).optional()
});

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    await ensureDefaultTemplates();

    const templates = await prisma.questionTemplate.findMany({
      where: {
        OR: [{ userId: null }, { userId: req.user.id }]
      },
      orderBy: [{ userId: "asc" }, { createdAt: "desc" }, { id: "desc" }]
    });

    const formatted = templates.map((t) => ({
      ...t,
      isDefault: t.userId === null
    }));

    return res.status(200).json({
      success: true,
      templates: formatted
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/", validateBody(createTemplateSchema), async (req, res, next) => {
  try {
    const { templateName, templateText, customTemplate } = req.validatedBody;

    const template = await prisma.questionTemplate.create({
      data: {
        userId: req.user.id,
        templateName,
        templateText,
        customTemplate: customTemplate || templateText
      }
    });

    await logUsageEvent({
      userId: req.user.id,
      action: "create_template",
      metadata: { templateId: template.id, templateName: template.templateName }
    });

    return res.status(201).json({
      success: true,
      message: "Template saved successfully.",
      template: { ...template, isDefault: false }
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
        error: "Invalid template ID."
      });
    }

    const existing = await prisma.questionTemplate.findFirst({
      where: { id, userId: req.user.id }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        error: "Custom template not found."
      });
    }

    await prisma.questionTemplate.delete({ where: { id } });

    await logUsageEvent({
      userId: req.user.id,
      action: "delete_template",
      metadata: { templateId: id }
    });

    return res.status(200).json({
      success: true,
      message: "Template removed successfully.",
      deletedId: id
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
