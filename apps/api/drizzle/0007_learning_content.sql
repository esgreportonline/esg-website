CREATE TABLE "learning_asset_progress" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"asset_code" text NOT NULL,
	"asset_version" integer NOT NULL,
	"intervals" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"coverage_seconds" double precision DEFAULT 0 NOT NULL,
	"active_seconds" double precision DEFAULT 0 NOT NULL,
	"session_started_at" timestamp with time zone,
	"last_event_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learning_assets" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"release_id" uuid NOT NULL,
	"code" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"duration_seconds" integer DEFAULT 0 NOT NULL,
	"mandatory_platform" boolean DEFAULT false NOT NULL,
	"approval" text DEFAULT 'pending' NOT NULL,
	"file_id" uuid,
	"asset_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_assets_kind_check" CHECK ("learning_assets"."kind" in ('image', 'video')),
	CONSTRAINT "learning_assets_approval_check" CHECK ("learning_assets"."approval" in ('pending', 'changes', 'approved', 'rejected')),
	CONSTRAINT "learning_assets_duration_check" CHECK ("learning_assets"."duration_seconds" >= 0)
);
--> statement-breakpoint
CREATE TABLE "learning_enrollments" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"level" integer NOT NULL,
	"industry" text DEFAULT 'general' NOT NULL,
	"display_name" text NOT NULL,
	"name_confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_enrollments_level_check" CHECK ("learning_enrollments"."level" between 1 and 5),
	CONSTRAINT "learning_enrollments_industry_check" CHECK ("learning_enrollments"."industry" in ('general', 'manufacturing', 'education', 'food', 'hospitality'))
);
--> statement-breakpoint
CREATE TABLE "learning_questions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"release_id" uuid NOT NULL,
	"code" text NOT NULL,
	"level" integer NOT NULL,
	"industry" text DEFAULT 'general' NOT NULL,
	"cluster" text NOT NULL,
	"domain" text,
	"format" text DEFAULT 'text' NOT NULL,
	"topic" text DEFAULT '' NOT NULL,
	"prompt" text NOT NULL,
	"options" jsonb NOT NULL,
	"answer_key" jsonb NOT NULL,
	"explanation" text DEFAULT '' NOT NULL,
	"asset_code" text,
	"required_study" boolean DEFAULT false NOT NULL,
	"required_asset_code" text,
	"min_seconds" integer DEFAULT 0 NOT NULL,
	"points" integer DEFAULT 1 NOT NULL,
	"source" text DEFAULT '' NOT NULL,
	"approval" text DEFAULT 'pending' NOT NULL,
	"reviewer" text,
	"reviewed_on" text,
	"note" text,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_questions_level_check" CHECK ("learning_questions"."level" between 1 and 5),
	CONSTRAINT "learning_questions_industry_check" CHECK ("learning_questions"."industry" in ('general', 'manufacturing', 'education', 'food', 'hospitality')),
	CONSTRAINT "learning_questions_cluster_check" CHECK ("learning_questions"."cluster" in ('esg', 'platform')),
	CONSTRAINT "learning_questions_format_check" CHECK ("learning_questions"."format" in ('text', 'image', 'video')),
	CONSTRAINT "learning_questions_domain_check" CHECK ("learning_questions"."domain" is null or "learning_questions"."domain" in ('environment', 'social', 'governance', 'data_evidence', 'reporting_action')),
	CONSTRAINT "learning_questions_approval_check" CHECK ("learning_questions"."approval" in ('pending', 'changes', 'approved', 'rejected')),
	CONSTRAINT "learning_questions_points_check" CHECK ("learning_questions"."points" > 0)
);
--> statement-breakpoint
CREATE TABLE "learning_releases" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"version" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"config" jsonb NOT NULL,
	"content_version" text,
	"note" text,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_releases_version_key" UNIQUE("version"),
	CONSTRAINT "learning_releases_status_check" CHECK ("learning_releases"."status" in ('draft', 'published', 'archived'))
);
--> statement-breakpoint
ALTER TABLE "files" DROP CONSTRAINT "files_kind_check";--> statement-breakpoint
ALTER TABLE "learning_asset_progress" ADD CONSTRAINT "learning_asset_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_assets" ADD CONSTRAINT "learning_assets_release_id_learning_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."learning_releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_assets" ADD CONSTRAINT "learning_assets_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_enrollments" ADD CONSTRAINT "learning_enrollments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_questions" ADD CONSTRAINT "learning_questions_release_id_learning_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."learning_releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "learning_asset_progress_user_asset_key" ON "learning_asset_progress" USING btree ("user_id","asset_code","asset_version");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_assets_release_code_key" ON "learning_assets" USING btree ("release_id","code");--> statement-breakpoint
CREATE INDEX "learning_assets_file_id_idx" ON "learning_assets" USING btree ("file_id");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_enrollments_user_level_industry_key" ON "learning_enrollments" USING btree ("user_id","level","industry");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_questions_release_code_key" ON "learning_questions" USING btree ("release_id","code");--> statement-breakpoint
CREATE INDEX "learning_questions_release_level_idx" ON "learning_questions" USING btree ("release_id","level");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_releases_single_published_idx" ON "learning_releases" USING btree ("status") WHERE "learning_releases"."status" = 'published';--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_kind_check" CHECK ("files"."kind" in ('logo', 'evidence', 'export_pdf', 'export_docx', 'post_image', 'post_cover', 'learning_media'));