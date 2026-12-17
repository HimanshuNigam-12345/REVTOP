import { Router } from "express";
import { checkDatabaseHealth } from "../db/prisma.js";

const router = Router();

router.get("/", async (_req, res) => {
  try {
    await checkDatabaseHealth();
    res.status(200).json({
      success: true,
      status: "ok",
      service: "revtop-api",
      database: "connected",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      status: "degraded",
      service: "revtop-api",
      database: "disconnected",
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

export default router;
