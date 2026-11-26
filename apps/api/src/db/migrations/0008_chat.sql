ALTER TABLE "chat_messages" ADD COLUMN "question_id" uuid;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD COLUMN "top_score" real;--> statement-breakpoint
ALTER TABLE "kb_documents" ADD COLUMN "show_in_help" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_question_id_chat_messages_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."chat_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chat_messages_assistant_created_idx" ON "chat_messages" USING btree ("created_at" DESC NULLS LAST) WHERE "chat_messages"."role" = 'assistant';--> statement-breakpoint
CREATE INDEX "kb_documents_status_idx" ON "kb_documents" USING btree ("status");