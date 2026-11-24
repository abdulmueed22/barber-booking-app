CREATE TABLE "cities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(80) NOT NULL,
	"slug" varchar(90) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cities_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "moderated_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "cities_name_lower_unique" ON "cities" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "admin_logs_target_idx" ON "admin_logs" USING btree ("target_type","target_id","created_at");--> statement-breakpoint
CREATE INDEX "bookings_starts_at_idx" ON "bookings" USING btree ("starts_at");--> statement-breakpoint
-- Back-fill: one city per distinct shop city (case-insensitive), so the filter list keeps today's cities (task 9.7).
INSERT INTO "cities" ("name", "slug")
SELECT DISTINCT ON (lower(trim("city"))) initcap(trim("city")),
  trim(both '-' from regexp_replace(lower(trim("city")), '[^a-z0-9]+', '-', 'g'))
FROM "shops"
WHERE "city" IS NOT NULL AND length(trim("city")) >= 2
  AND trim(both '-' from regexp_replace(lower(trim("city")), '[^a-z0-9]+', '-', 'g')) <> ''
ORDER BY lower(trim("city"))
ON CONFLICT DO NOTHING;
