CREATE INDEX "document_chunks_embedding_hnsw_idx" ON "document_chunks" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "shops_name_trgm_idx" ON "shops" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "one_review_per_booking" UNIQUE("booking_id");--> statement-breakpoint
ALTER TABLE "booking_services" ADD CONSTRAINT "booking_services_values_valid" CHECK (price_at_booking >= 0 AND duration_at_booking > 0);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "valid_range" CHECK (ends_at > starts_at);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_total_price_nonneg" CHECK (total_price >= 0);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_walk_in_customer" CHECK (is_walk_in OR customer_id IS NOT NULL);--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_duration_range" CHECK (duration_min BETWEEN 5 AND 480);--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_price_nonneg" CHECK (price >= 0);--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_rating_values" CHECK (rating IS NULL OR rating IN (-1, 1));--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "rating_range" CHECK (rating BETWEEN 1 AND 5);--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_report_count_nonneg" CHECK (report_count >= 0);--> statement-breakpoint
ALTER TABLE "shop_hours" ADD CONSTRAINT "shop_hours_weekday_range" CHECK (weekday BETWEEN 0 AND 6);--> statement-breakpoint
ALTER TABLE "shop_hours" ADD CONSTRAINT "shop_hours_open_range" CHECK (is_closed OR (opens_at IS NOT NULL AND closes_at IS NOT NULL AND closes_at > opens_at));--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_booking_window" CHECK (min_notice_min >= 0 AND max_days_ahead BETWEEN 1 AND 365);--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_rating_range" CHECK (avg_rating BETWEEN 0 AND 5 AND review_count >= 0);--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_lat_lng_range" CHECK ((lat IS NULL OR lat BETWEEN -90 AND 90) AND (lng IS NULL OR lng BETWEEN -180 AND 180));--> statement-breakpoint
ALTER TABLE "time_off" ADD CONSTRAINT "time_off_valid_range" CHECK (ends_at > starts_at);