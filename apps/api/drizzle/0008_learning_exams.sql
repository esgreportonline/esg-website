CREATE TABLE "learning_attempts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"release_id" uuid NOT NULL,
	"level" integer NOT NULL,
	"industry" text DEFAULT 'general' NOT NULL,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deadline_at" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone,
	"exam" jsonb NOT NULL,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"result" jsonb,
	"score_total" double precision,
	"passed_theory" boolean,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_attempts_status_check" CHECK ("learning_attempts"."status" in ('in_progress', 'submitted')),
	CONSTRAINT "learning_attempts_level_check" CHECK ("learning_attempts"."level" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "learning_credential_counters" (
	"level" integer NOT NULL,
	"year" integer NOT NULL,
	"last_number" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learning_credentials" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"credential_id" text NOT NULL,
	"user_id" uuid,
	"attempt_id" uuid,
	"level" integer NOT NULL,
	"industry" text DEFAULT 'general' NOT NULL,
	"recipient_name" text NOT NULL,
	"grade" text NOT NULL,
	"score_total" double precision NOT NULL,
	"score_esg" double precision NOT NULL,
	"score_platform" double precision NOT NULL,
	"domains" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"release_version" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'issued' NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" text,
	"revoked_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_credentials_credential_id_key" UNIQUE("credential_id"),
	CONSTRAINT "learning_credentials_status_check" CHECK ("learning_credentials"."status" in ('issued', 'revoked')),
	CONSTRAINT "learning_credentials_level_check" CHECK ("learning_credentials"."level" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "learning_attempts" ADD CONSTRAINT "learning_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_attempts" ADD CONSTRAINT "learning_attempts_enrollment_id_learning_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."learning_enrollments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_attempts" ADD CONSTRAINT "learning_attempts_release_id_learning_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."learning_releases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_credentials" ADD CONSTRAINT "learning_credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_credentials" ADD CONSTRAINT "learning_credentials_attempt_id_learning_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."learning_attempts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "learning_attempts_single_open_idx" ON "learning_attempts" USING btree ("user_id","level","industry") WHERE "learning_attempts"."status" = 'in_progress';--> statement-breakpoint
CREATE INDEX "learning_attempts_user_idx" ON "learning_attempts" USING btree ("user_id","level","industry","started_at");--> statement-breakpoint
CREATE INDEX "learning_attempts_enrollment_idx" ON "learning_attempts" USING btree ("enrollment_id");--> statement-breakpoint
CREATE INDEX "learning_attempts_release_idx" ON "learning_attempts" USING btree ("release_id");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_credential_counters_key" ON "learning_credential_counters" USING btree ("level","year");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_credentials_attempt_key" ON "learning_credentials" USING btree ("attempt_id");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_credentials_single_issued_idx" ON "learning_credentials" USING btree ("user_id","level","industry") WHERE "learning_credentials"."status" = 'issued';--> statement-breakpoint
CREATE INDEX "learning_credentials_user_idx" ON "learning_credentials" USING btree ("user_id");