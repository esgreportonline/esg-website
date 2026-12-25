CREATE TABLE "post_categories" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"code" text NOT NULL,
	"section" text NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "post_categories_section_check" CHECK ("post_categories"."section" in ('thanh-tuu', 'tin-tuc')),
	CONSTRAINT "post_categories_position_check" CHECK ("post_categories"."position" >= 0),
	CONSTRAINT "post_categories_name_check" CHECK (length(btrim("post_categories"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "featured_client_settings" (
	"singleton" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"display_mode" text DEFAULT 'tabs' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "featured_client_settings_singleton_check" CHECK ("featured_client_settings"."singleton"),
	CONSTRAINT "featured_client_settings_mode_check" CHECK ("featured_client_settings"."display_mode" in ('tabs', 'all'))
);
--> statement-breakpoint
CREATE TABLE "press_items" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"code" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"source" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"article_url" text,
	"video_file_id" uuid,
	"video_link" text,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "press_items_kind_check" CHECK ("press_items"."kind" in ('video', 'article')),
	CONSTRAINT "press_items_position_check" CHECK ("press_items"."position" >= 0),
	CONSTRAINT "press_items_shape_check" CHECK (("press_items"."kind" = 'article' and "press_items"."article_url" is not null and "press_items"."video_file_id" is null and "press_items"."video_link" is null)
        or ("press_items"."kind" = 'video' and "press_items"."article_url" is null and (("press_items"."video_file_id" is not null)::int + ("press_items"."video_link" is not null)::int) = 1))
);
--> statement-breakpoint
ALTER TABLE "files" DROP CONSTRAINT "files_kind_check";--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "press_items" ADD CONSTRAINT "press_items_video_file_id_files_id_fk" FOREIGN KEY ("video_file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "post_categories_code_key" ON "post_categories" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "post_categories_section_name_key" ON "post_categories" USING btree ("section","name");--> statement-breakpoint
CREATE INDEX "post_categories_section_position_idx" ON "post_categories" USING btree ("section","position");--> statement-breakpoint
CREATE UNIQUE INDEX "press_items_code_key" ON "press_items" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "press_items_position_key" ON "press_items" USING btree ("position");--> statement-breakpoint
CREATE INDEX "press_items_video_file_id_idx" ON "press_items" USING btree ("video_file_id");--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_category_id_post_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."post_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "posts_category_id_idx" ON "posts" USING btree ("category_id");--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_kind_check" CHECK ("files"."kind" in ('logo', 'evidence', 'export_pdf', 'export_docx', 'post_image', 'post_cover', 'learning_media', 'practice_file', 'press_video'));--> statement-breakpoint
INSERT INTO "featured_client_settings" ("singleton", "display_mode") VALUES (true, 'tabs');--> statement-breakpoint
INSERT INTO "post_categories" ("code", "section", "name", "position") VALUES
	('su-kien', 'thanh-tuu', 'Sự kiện', 0),
	('dau-moc', 'thanh-tuu', 'Dấu mốc', 1),
	('giai-thuong-ghi-nhan', 'thanh-tuu', 'Giải thưởng & ghi nhận', 2),
	('gioi-thieu-esg-report-online', 'tin-tuc', 'Giới thiệu ESG Report Online', 0),
	('kien-thuc-esg', 'tin-tuc', 'Kiến thức ESG', 1),
	('moi-truong', 'tin-tuc', 'Môi trường', 2),
	('xa-hoi', 'tin-tuc', 'Xã hội', 3),
	('quan-tri', 'tin-tuc', 'Quản trị', 4),
	('thi-truong-chinh-sach', 'tin-tuc', 'Thị trường & chính sách', 5);--> statement-breakpoint
INSERT INTO "post_categories" ("code", "section", "name", "position")
SELECT
	'chuyen-muc-' || substr(md5(x."section" || '|' || x."name"), 1, 10),
	x."section",
	x."name",
	(SELECT count(*) FROM "post_categories" s WHERE s."section" = x."section")::integer + (row_number() OVER (PARTITION BY x."section" ORDER BY x."name"))::integer - 1
FROM (
	SELECT DISTINCT p."section", btrim(p."category") AS "name"
	FROM "posts" p
	WHERE btrim(p."category") <> ''
		AND NOT EXISTS (
			SELECT 1 FROM "post_categories" c WHERE c."section" = p."section" AND c."name" = btrim(p."category")
		)
) x;--> statement-breakpoint
UPDATE "posts" SET "category_id" = c."id"
FROM "post_categories" c
WHERE btrim("posts"."category") <> '' AND c."section" = "posts"."section" AND c."name" = btrim("posts"."category");--> statement-breakpoint
DO $$
DECLARE
	missing integer;
	mismatched integer;
BEGIN
	SELECT count(*) INTO missing FROM "posts" WHERE btrim("category") <> '' AND "category_id" IS NULL;
	IF missing > 0 THEN
		RAISE EXCEPTION 'Chuyển chuyên mục thất bại: % bài chưa gắn chuyên mục', missing;
	END IF;
	SELECT count(*) INTO mismatched FROM "posts" p
	JOIN "post_categories" c ON c."id" = p."category_id"
	WHERE c."name" <> btrim(p."category") OR c."section" <> p."section";
	IF mismatched > 0 THEN
		RAISE EXCEPTION 'Chuyển chuyên mục thất bại: % bài lệch tên hoặc mục', mismatched;
	END IF;
END $$;
