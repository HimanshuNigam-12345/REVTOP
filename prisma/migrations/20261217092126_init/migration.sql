-- CreateTable
CREATE TABLE "user_profiles" (
    "user_id" SERIAL NOT NULL,
    "username" VARCHAR(50) NOT NULL,
    "password" VARCHAR(255) NOT NULL,
    "first_name" VARCHAR(50),
    "last_name" VARCHAR(50),
    "join_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "generated_questions" (
    "question_id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "question_type" VARCHAR(30) NOT NULL DEFAULT 'mcq',
    "difficulty" VARCHAR(20) NOT NULL DEFAULT 'medium',
    "input_type" VARCHAR(20) NOT NULL DEFAULT 'text',
    "source_title" VARCHAR(255),
    "question_text" TEXT NOT NULL,
    "payload" JSONB,
    "generated_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "generated_questions_pkey" PRIMARY KEY ("question_id")
);

-- CreateTable
CREATE TABLE "question_templates" (
    "template_id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "template_name" VARCHAR(100) NOT NULL,
    "template_text" TEXT NOT NULL,
    "custom_template" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_templates_pkey" PRIMARY KEY ("template_id")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "user_id" INTEGER NOT NULL,
    "theme" VARCHAR(20) NOT NULL DEFAULT 'classic',
    "language" VARCHAR(20) NOT NULL DEFAULT 'en',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "usage_analytics" (
    "analytics_id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "action" VARCHAR(100) NOT NULL,
    "metadata" JSONB,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usage_analytics_pkey" PRIMARY KEY ("analytics_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_username_key" ON "user_profiles"("username");

-- CreateIndex
CREATE INDEX "generated_questions_user_id_question_type_idx" ON "generated_questions"("user_id", "question_type");

-- CreateIndex
CREATE INDEX "question_templates_user_id_idx" ON "question_templates"("user_id");

-- CreateIndex
CREATE INDEX "usage_analytics_user_id_timestamp_idx" ON "usage_analytics"("user_id", "timestamp");

-- AddForeignKey
ALTER TABLE "generated_questions" ADD CONSTRAINT "generated_questions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_profiles"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_templates" ADD CONSTRAINT "question_templates_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_profiles"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_profiles"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usage_analytics" ADD CONSTRAINT "usage_analytics_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_profiles"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;
