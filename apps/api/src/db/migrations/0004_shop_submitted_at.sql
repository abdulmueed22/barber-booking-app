ALTER TABLE "shops" ADD COLUMN "submitted_at" timestamp with time zone;--> statement-breakpoint
-- Existing shops were created before the onboarding wizard, so treat them as submitted.
UPDATE "shops" SET "submitted_at" = "created_at" WHERE "submitted_at" IS NULL;
