-- AlterTable
ALTER TABLE "generated_questions" ADD COLUMN     "concept" VARCHAR(120);

-- CreateIndex
CREATE INDEX "generated_questions_user_id_concept_idx" ON "generated_questions"("user_id", "concept");
