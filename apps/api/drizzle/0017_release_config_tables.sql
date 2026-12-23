CREATE TABLE "learning_exam_matrix" (
	"release_id" uuid NOT NULL,
	"level" integer NOT NULL,
	"total" integer NOT NULL,
	"esg" integer NOT NULL,
	"platform" integer NOT NULL,
	"minutes" integer NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	CONSTRAINT "learning_exam_matrix_pkey" PRIMARY KEY("release_id","level"),
	CONSTRAINT "learning_exam_matrix_level_check" CHECK ("learning_exam_matrix"."level" between 1 and 5),
	CONSTRAINT "learning_exam_matrix_total_check" CHECK ("learning_exam_matrix"."total" = "learning_exam_matrix"."esg" + "learning_exam_matrix"."platform"),
	CONSTRAINT "learning_exam_matrix_counts_check" CHECK ("learning_exam_matrix"."esg" >= 0 and "learning_exam_matrix"."platform" >= 0 and "learning_exam_matrix"."minutes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "learning_release_mandatory_videos" (
	"release_id" uuid NOT NULL,
	"asset_code" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "learning_release_mandatory_videos_pkey" PRIMARY KEY("release_id","asset_code")
);
--> statement-breakpoint
CREATE TABLE "learning_release_open_levels" (
	"release_id" uuid NOT NULL,
	"level" integer NOT NULL,
	CONSTRAINT "learning_release_open_levels_pkey" PRIMARY KEY("release_id","level"),
	CONSTRAINT "learning_release_open_levels_level_check" CHECK ("learning_release_open_levels"."level" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "learning_releases" ALTER COLUMN "config" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_releases" ADD COLUMN "gate_version" text DEFAULT 'ERO-ONBOARD-1.0' NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_releases" ADD COLUMN "overall_pass_rate" double precision DEFAULT 0.8 NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_releases" ADD COLUMN "platform_pass_rate" double precision DEFAULT 0.8 NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_releases" ADD COLUMN "platform_score_share" double precision DEFAULT 0.2 NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_releases" ADD COLUMN "video_coverage_ratio" double precision DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_releases" ADD COLUMN "video_max_speed" double precision DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_releases" ADD COLUMN "read_active_seconds" integer DEFAULT 45 NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_releases" ADD COLUMN "retry_cooldown_hours" integer DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "learning_exam_matrix" ADD CONSTRAINT "learning_exam_matrix_release_id_learning_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."learning_releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_release_mandatory_videos" ADD CONSTRAINT "learning_release_mandatory_videos_release_id_learning_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."learning_releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_release_open_levels" ADD CONSTRAINT "learning_release_open_levels_release_id_learning_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."learning_releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "learning_release_mandatory_videos_position_key" ON "learning_release_mandatory_videos" USING btree ("release_id","position");--> statement-breakpoint
UPDATE "learning_releases" SET
	"gate_version" = coalesce(nullif("config"->>'gateVersion', ''), "gate_version"),
	"overall_pass_rate" = coalesce(("config"->>'overallPassRate')::double precision, "overall_pass_rate"),
	"platform_pass_rate" = coalesce(("config"->>'platformPassRate')::double precision, "platform_pass_rate"),
	"platform_score_share" = coalesce(("config"->>'platformScoreShare')::double precision, "platform_score_share"),
	"video_coverage_ratio" = coalesce(("config"->>'videoCoverageRatio')::double precision, "video_coverage_ratio"),
	"video_max_speed" = coalesce(("config"->>'videoMaxSpeed')::double precision, "video_max_speed"),
	"read_active_seconds" = coalesce(round(("config"->>'readActiveSeconds')::numeric)::integer, "read_active_seconds"),
	"retry_cooldown_hours" = coalesce(round(("config"->>'retryCooldownHours')::numeric)::integer, "retry_cooldown_hours")
WHERE "config" IS NOT NULL;--> statement-breakpoint
INSERT INTO "learning_release_open_levels" ("release_id", "level")
SELECT DISTINCT r."id", (l.value)::integer
FROM "learning_releases" r, jsonb_array_elements_text(
	CASE WHEN jsonb_typeof(r."config"->'openLevels') = 'array' THEN r."config"->'openLevels' ELSE '[]'::jsonb END
) AS l(value)
WHERE r."config" IS NOT NULL;--> statement-breakpoint
INSERT INTO "learning_release_mandatory_videos" ("release_id", "asset_code", "position")
SELECT r."id", v.code, row_number() OVER (PARTITION BY r."id" ORDER BY min(v.ord))
FROM "learning_releases" r, jsonb_array_elements_text(
	CASE WHEN jsonb_typeof(r."config"->'mandatoryVideos') = 'array' THEN r."config"->'mandatoryVideos' ELSE '[]'::jsonb END
) WITH ORDINALITY AS v(code, ord)
WHERE r."config" IS NOT NULL AND v.code <> ''
GROUP BY r."id", v.code;--> statement-breakpoint
INSERT INTO "learning_exam_matrix" ("release_id", "level", "total", "esg", "platform", "minutes", "note")
SELECT r."id", m.key::integer,
	round((m.value->>'total')::numeric)::integer,
	round((m.value->>'esg')::numeric)::integer,
	round((m.value->>'platform')::numeric)::integer,
	round((m.value->>'minutes')::numeric)::integer,
	coalesce(m.value->>'note', '')
FROM "learning_releases" r, jsonb_each(
	CASE WHEN jsonb_typeof(r."config"->'matrix') = 'object' THEN r."config"->'matrix' ELSE '{}'::jsonb END
) AS m(key, value)
WHERE r."config" IS NOT NULL AND m.key ~ '^[1-5]$';--> statement-breakpoint
DO $$
DECLARE
	expected_levels integer;
	actual_levels integer;
	expected_videos integer;
	actual_videos integer;
	expected_matrix integer;
	actual_matrix integer;
	mismatched integer;
BEGIN
	SELECT count(*) INTO expected_levels FROM (
		SELECT DISTINCT r."id", l.value FROM "learning_releases" r,
		jsonb_array_elements_text(CASE WHEN jsonb_typeof(r."config"->'openLevels') = 'array' THEN r."config"->'openLevels' ELSE '[]'::jsonb END) AS l(value)
		WHERE r."config" IS NOT NULL
	) q;
	SELECT count(*) INTO actual_levels FROM "learning_release_open_levels";
	IF expected_levels <> actual_levels THEN
		RAISE EXCEPTION 'Chuyển cấp mở thất bại: JSON % dòng, bảng mới % dòng', expected_levels, actual_levels;
	END IF;
	SELECT count(*) INTO expected_videos FROM (
		SELECT DISTINCT r."id", v.code FROM "learning_releases" r,
		jsonb_array_elements_text(CASE WHEN jsonb_typeof(r."config"->'mandatoryVideos') = 'array' THEN r."config"->'mandatoryVideos' ELSE '[]'::jsonb END) AS v(code)
		WHERE r."config" IS NOT NULL AND v.code <> ''
	) q;
	SELECT count(*) INTO actual_videos FROM "learning_release_mandatory_videos";
	IF expected_videos <> actual_videos THEN
		RAISE EXCEPTION 'Chuyển video bắt buộc thất bại: JSON % dòng, bảng mới % dòng', expected_videos, actual_videos;
	END IF;
	SELECT count(*) INTO expected_matrix FROM "learning_releases" r,
		jsonb_each(CASE WHEN jsonb_typeof(r."config"->'matrix') = 'object' THEN r."config"->'matrix' ELSE '{}'::jsonb END) AS m(key, value)
		WHERE r."config" IS NOT NULL AND m.key ~ '^[1-5]$';
	SELECT count(*) INTO actual_matrix FROM "learning_exam_matrix";
	IF expected_matrix <> actual_matrix THEN
		RAISE EXCEPTION 'Chuyển ma trận đề thi thất bại: JSON % dòng, bảng mới % dòng', expected_matrix, actual_matrix;
	END IF;
	SELECT count(*) INTO mismatched FROM "learning_releases"
	WHERE "config" IS NOT NULL AND (
		("config" ? 'overallPassRate' AND abs(("config"->>'overallPassRate')::double precision - "overall_pass_rate") > 1e-9)
		OR ("config" ? 'platformPassRate' AND abs(("config"->>'platformPassRate')::double precision - "platform_pass_rate") > 1e-9)
		OR ("config" ? 'platformScoreShare' AND abs(("config"->>'platformScoreShare')::double precision - "platform_score_share") > 1e-9)
		OR ("config" ? 'videoCoverageRatio' AND abs(("config"->>'videoCoverageRatio')::double precision - "video_coverage_ratio") > 1e-9)
		OR ("config" ? 'videoMaxSpeed' AND abs(("config"->>'videoMaxSpeed')::double precision - "video_max_speed") > 1e-9)
		OR ("config" ? 'readActiveSeconds' AND round(("config"->>'readActiveSeconds')::numeric) <> "read_active_seconds")
		OR ("config" ? 'retryCooldownHours' AND round(("config"->>'retryCooldownHours')::numeric) <> "retry_cooldown_hours")
	);
	IF mismatched > 0 THEN
		RAISE EXCEPTION 'Chuyển ngưỡng cấu hình thất bại: % phiên bản lệch giá trị', mismatched;
	END IF;
END $$;--> statement-breakpoint
ALTER TABLE "learning_releases" ADD CONSTRAINT "learning_releases_thresholds_check" CHECK ("learning_releases"."overall_pass_rate" between 0 and 1 and "learning_releases"."platform_pass_rate" between 0 and 1 and "learning_releases"."platform_score_share" between 0 and 1 and "learning_releases"."video_coverage_ratio" between 0 and 1);--> statement-breakpoint
ALTER TABLE "learning_releases" ADD CONSTRAINT "learning_releases_limits_check" CHECK ("learning_releases"."video_max_speed" > 0 and "learning_releases"."read_active_seconds" >= 0 and "learning_releases"."retry_cooldown_hours" >= 0);