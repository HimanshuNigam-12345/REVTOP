import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { requireAuth, signAuthToken } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { logUsageEvent } from "../services/analyticsService.js";
import { sanitizeUser } from "../utils/sanitize.js";

const router = Router();

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters.")
    .max(50, "Username must be at most 50 characters.")
    .regex(
      /^[a-zA-Z0-9_-]+$/,
      "Username may only contain letters, numbers, underscores, and hyphens."
    ),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters.")
    .max(128, "Password must be at most 128 characters."),
  firstName: z.string().trim().max(50).optional().default(""),
  lastName: z.string().trim().max(50).optional().default("")
});

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required."),
  password: z.string().min(1, "Password is required.")
});

router.post("/register", validateBody(registerSchema), async (req, res, next) => {
  try {
    const { username, password, firstName, lastName } = req.validatedBody;

    const existing = await prisma.userProfile.findUnique({
      where: { username }
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: "Username is already taken."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.userProfile.create({
      data: {
        username,
        password: hashedPassword,
        firstName: firstName || null,
        lastName: lastName || null,
        preference: {
          create: {
            theme: "classic",
            language: "en",
            responseLanguage: "en"
          }
        }
      }
    });

    await logUsageEvent({
      userId: user.id,
      action: "register",
      metadata: { username: user.username }
    });

    const token = signAuthToken(user);

    return res.status(201).json({
      success: true,
      message: "Registration successful.",
      token,
      user: sanitizeUser(user)
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/login", validateBody(loginSchema), async (req, res, next) => {
  try {
    const { username, password } = req.validatedBody;

    const user = await prisma.userProfile.findUnique({
      where: { username }
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        error: "Invalid username or password."
      });
    }

    const passwordValid = await bcrypt.compare(password, user.password);
    if (!passwordValid) {
      return res.status(401).json({
        success: false,
        error: "Invalid username or password."
      });
    }

    await logUsageEvent({
      userId: user.id,
      action: "login",
      metadata: { username: user.username }
    });

    const token = signAuthToken(user);

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      token,
      user: sanitizeUser(user)
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.userProfile.findUnique({
      where: { id: req.user.id },
      include: { preference: true }
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        error: "User account no longer exists."
      });
    }

    return res.status(200).json({
      success: true,
      user: sanitizeUser(user),
      preferences:
        user.preference ??
        { theme: "classic", language: "en", responseLanguage: "en" }
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
