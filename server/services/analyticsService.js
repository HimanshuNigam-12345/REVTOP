import { prisma } from "../db/prisma.js";

/**
 * Record a user or system action in UsageAnalytic.
 */
export async function logUsageEvent({ userId = null, action, metadata = null }) {
  try {
    return await prisma.usageAnalytic.create({
      data: {
        userId,
        action,
        metadata
      }
    });
  } catch (error) {
    console.warn("Failed to record usage analytic:", error.message);
    return null;
  }
}
