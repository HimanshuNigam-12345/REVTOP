import { Router } from "express";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const userId = req.user.id;

    const [
      totalGenerations,
      savedItemsCount,
      customTemplatesCount,
      groupedTypes,
      recentActions
    ] = await Promise.all([
      prisma.usageAnalytic.count({
        where: { userId, action: "generate" }
      }),
      prisma.generatedQuestion.count({
        where: { userId }
      }),
      prisma.questionTemplate.count({
        where: { userId }
      }),
      prisma.generatedQuestion.groupBy({
        by: ["questionType"],
        where: { userId },
        _count: { questionType: true }
      }),
      prisma.usageAnalytic.findMany({
        where: { userId },
        orderBy: [{ timestamp: "desc" }, { id: "desc" }],
        take: 10,
        select: {
          id: true,
          action: true,
          metadata: true,
          timestamp: true
        }
      })
    ]);

    const savedBreakdown = {};
    for (const row of groupedTypes) {
      savedBreakdown[row.questionType] = row._count.questionType;
    }

    return res.status(200).json({
      success: true,
      analytics: {
        totalGenerations,
        savedItemsCount,
        customTemplatesCount,
        savedBreakdown,
        recentActions
      }
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
