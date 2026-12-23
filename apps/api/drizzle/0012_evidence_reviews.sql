CREATE TABLE "evidence_reviews" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"evidence_file_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reason" text,
	"confidence" integer,
	"note" text,
	"model" text,
	"prompt_version" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_reviews_evidence_file_id_key" UNIQUE("evidence_file_id"),
	CONSTRAINT "evidence_reviews_status_check" CHECK ("evidence_reviews"."status" in ('pending', 'valid', 'invalid', 'unchecked')),
	CONSTRAINT "evidence_reviews_reason_check" CHECK ("evidence_reviews"."reason" is null or "evidence_reviews"."reason" in ('blank_or_unreadable', 'unrelated', 'contradicts_answer', 'looks_fabricated', 'ai_unavailable', 'ai_quota', 'ai_error')),
	CONSTRAINT "evidence_reviews_confidence_check" CHECK ("evidence_reviews"."confidence" is null or ("evidence_reviews"."confidence" >= 0 and "evidence_reviews"."confidence" <= 100))
);
--> statement-breakpoint
ALTER TABLE "evidence_reviews" ADD CONSTRAINT "evidence_reviews_evidence_file_id_evidence_files_id_fk" FOREIGN KEY ("evidence_file_id") REFERENCES "public"."evidence_files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evidence_reviews_pending_idx" ON "evidence_reviews" USING btree ("updated_at") WHERE "evidence_reviews"."status" = 'pending';
--> statement-breakpoint
INSERT INTO "evidence_reviews" ("evidence_file_id", "status", "reason", "reviewed_at") SELECT "id", 'unchecked', 'ai_unavailable', now() FROM "evidence_files";
