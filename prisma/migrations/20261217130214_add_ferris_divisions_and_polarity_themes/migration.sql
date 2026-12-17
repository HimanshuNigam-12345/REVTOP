-- AlterTable
ALTER TABLE "user_preferences" ADD COLUMN     "ferris_divisions" INTEGER NOT NULL DEFAULT 2,
ALTER COLUMN "theme" SET DATA TYPE VARCHAR(30);
