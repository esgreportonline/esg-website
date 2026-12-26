ALTER TABLE "evidence_reviews" ADD COLUMN "override_status" text;--> statement-breakpoint
ALTER TABLE "evidence_reviews" ADD COLUMN "override_note" text;--> statement-breakpoint
ALTER TABLE "evidence_reviews" ADD COLUMN "overridden_by_admin_id" uuid;--> statement-breakpoint
ALTER TABLE "evidence_reviews" ADD COLUMN "overridden_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "evidence_reviews" ADD CONSTRAINT "evidence_reviews_overridden_by_admin_id_admin_users_id_fk" FOREIGN KEY ("overridden_by_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_reviews" ADD CONSTRAINT "evidence_reviews_override_check" CHECK ("evidence_reviews"."override_status" is null or "evidence_reviews"."override_status" in ('valid', 'invalid'));