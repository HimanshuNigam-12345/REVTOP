import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__revtopPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"]
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__revtopPrisma = prisma;
}

/**
 * Verify live PostgreSQL connectivity with a lightweight query.
 */
export async function checkDatabaseHealth() {
  await prisma.$queryRaw`SELECT 1`;
  return true;
}
