ALTER TABLE "user_preferences"
ADD COLUMN "response_language" VARCHAR(20) NOT NULL DEFAULT 'en';

UPDATE "user_preferences"
SET "response_language" = "language";
