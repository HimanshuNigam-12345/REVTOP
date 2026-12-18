import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { logUsageEvent } from "../services/analyticsService.js";

const router = Router();

export const SUPPORTED_THEMES = [
  "classic",
  "emerald_coral",
  "teal_amber",
  "indigo_magenta",
  "light",
  "dark",
  "dark_emerald"
];

const preferencesSchema = z.object({
  theme: z.enum(SUPPORTED_THEMES, {
    errorMap: () => ({
      message: `Theme must be one of: ${SUPPORTED_THEMES.join(", ")}.`
    })
  }),
  language: z
    .string()
    .trim()
    .min(2, "Language code must be at least 2 characters.")
    .max(20, "Language code must be at most 20 characters."),
  responseLanguage: z
    .string()
    .trim()
    .min(2, "Response language code must be at least 2 characters.")
    .max(20, "Response language code must be at most 20 characters.")
    .optional(),
  ferrisDivisions: z.coerce.number().int().min(2).max(8).optional()
});

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const preferences = await prisma.userPreference.upsert({
      where: { userId: req.user.id },
      update: {},
      create: {
        userId: req.user.id,
        theme: "classic",
        language: "en",
        responseLanguage: "en",
        ferrisDivisions: 2
      }
    });

    return res.status(200).json({
      success: true,
      preferences
    });
  } catch (error) {
    return next(error);
  }
});

router.put("/", validateBody(preferencesSchema), async (req, res, next) => {
  try {
    const { theme, language, responseLanguage, ferrisDivisions } =
      req.validatedBody;

    const preferences = await prisma.userPreference.upsert({
      where: { userId: req.user.id },
      update: {
        theme,
        language,
        ...(responseLanguage !== undefined ? { responseLanguage } : {}),
        ...(ferrisDivisions !== undefined ? { ferrisDivisions } : {})
      },
      create: {
        userId: req.user.id,
        theme,
        language,
        responseLanguage: responseLanguage ?? language,
        ferrisDivisions: ferrisDivisions ?? 2
      }
    });

    await logUsageEvent({
      userId: req.user.id,
      action: "preferences_updated",
      metadata: {
        theme,
        language,
        responseLanguage: preferences.responseLanguage,
        ferrisDivisions: preferences.ferrisDivisions
      }
    });

    return res.status(200).json({
      success: true,
      message: "Preferences updated successfully.",
      preferences
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
