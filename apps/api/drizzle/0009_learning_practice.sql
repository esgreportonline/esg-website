CREATE TABLE "learning_practice_files" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"submission_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learning_practice_reviews" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"submission_id" uuid NOT NULL,
	"reviewer_id" uuid,
	"reviewer_name" text NOT NULL,
	"scores" jsonb NOT NULL,
	"score_percent" double precision NOT NULL,
	"required_met" boolean NOT NULL,
	"decision" text NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_practice_decision_check" CHECK ("learning_practice_reviews"."decision" in ('approved', 'revision', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "learning_practice_submissions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"release_id" uuid NOT NULL,
	"level" integer NOT NULL,
	"industry" text DEFAULT 'general' NOT NULL,
	"task_code" text NOT NULL,
	"task_title" text NOT NULL,
	"round" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'submitted' NOT NULL,
	"summary" text NOT NULL,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"locale" text DEFAULT 'vi' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_practice_status_check" CHECK ("learning_practice_submissions"."status" in ('submitted', 'revision', 'approved', 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "files" DROP CONSTRAINT "files_kind_check";--> statement-breakpoint
ALTER TABLE "learning_practice_files" ADD CONSTRAINT "learning_practice_files_submission_id_learning_practice_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."learning_practice_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_practice_files" ADD CONSTRAINT "learning_practice_files_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_practice_reviews" ADD CONSTRAINT "learning_practice_reviews_submission_id_learning_practice_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."learning_practice_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_practice_submissions" ADD CONSTRAINT "learning_practice_submissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_practice_submissions" ADD CONSTRAINT "learning_practice_submissions_enrollment_id_learning_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."learning_enrollments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_practice_submissions" ADD CONSTRAINT "learning_practice_submissions_attempt_id_learning_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."learning_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_practice_submissions" ADD CONSTRAINT "learning_practice_submissions_release_id_learning_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."learning_releases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "learning_practice_files_file_key" ON "learning_practice_files" USING btree ("file_id");--> statement-breakpoint
CREATE INDEX "learning_practice_files_submission_idx" ON "learning_practice_files" USING btree ("submission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_practice_reviews_submission_key" ON "learning_practice_reviews" USING btree ("submission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_practice_round_key" ON "learning_practice_submissions" USING btree ("attempt_id","round");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_practice_open_idx" ON "learning_practice_submissions" USING btree ("attempt_id") WHERE "learning_practice_submissions"."status" = 'submitted';--> statement-breakpoint
CREATE INDEX "learning_practice_queue_idx" ON "learning_practice_submissions" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE INDEX "learning_practice_user_idx" ON "learning_practice_submissions" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_kind_check" CHECK ("files"."kind" in ('logo', 'evidence', 'export_pdf', 'export_docx', 'post_image', 'post_cover', 'learning_media', 'practice_file'));