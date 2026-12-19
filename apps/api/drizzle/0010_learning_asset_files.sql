CREATE TABLE "learning_asset_files" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"asset_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"file_id" uuid NOT NULL,
	"duration_seconds" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_asset_files_locale_check" CHECK ("learning_asset_files"."locale" in ('en', 'fr', 'zh')),
	CONSTRAINT "learning_asset_files_duration_check" CHECK ("learning_asset_files"."duration_seconds" >= 0)
);
--> statement-breakpoint
ALTER TABLE "learning_asset_files" ADD CONSTRAINT "learning_asset_files_asset_id_learning_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."learning_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_asset_files" ADD CONSTRAINT "learning_asset_files_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "learning_asset_files_asset_locale_key" ON "learning_asset_files" USING btree ("asset_id","locale");--> statement-breakpoint
CREATE INDEX "learning_asset_files_file_id_idx" ON "learning_asset_files" USING btree ("file_id");