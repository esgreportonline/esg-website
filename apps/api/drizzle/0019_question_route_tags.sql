CREATE TABLE "question_route_tags" (
	"question_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"code" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "question_route_tags_pkey" PRIMARY KEY("question_id","kind","code"),
	CONSTRAINT "question_route_tags_kind_check" CHECK ("question_route_tags"."kind" in ('sector', 'capability')),
	CONSTRAINT "question_route_tags_code_check" CHECK (length(btrim("question_route_tags"."code")) > 0)
);
--> statement-breakpoint
ALTER TABLE "question_route_tags" ADD CONSTRAINT "question_route_tags_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "question_route_tags_position_key" ON "question_route_tags" USING btree ("question_id","kind","position");--> statement-breakpoint
CREATE INDEX "question_route_tags_lookup_idx" ON "question_route_tags" USING btree ("kind","code");--> statement-breakpoint
INSERT INTO "question_route_tags" ("question_id", "kind", "code", "position")
SELECT q."id", 'sector', t.code, (row_number() OVER (PARTITION BY q."id" ORDER BY min(t.ord)))::integer
FROM "questions" q, jsonb_array_elements_text(
	CASE WHEN jsonb_typeof(q."route"->'sector_any') = 'array' THEN q."route"->'sector_any' ELSE '[]'::jsonb END
) WITH ORDINALITY AS t(code, ord)
WHERE btrim(t.code) <> ''
GROUP BY q."id", t.code;--> statement-breakpoint
INSERT INTO "question_route_tags" ("question_id", "kind", "code", "position")
SELECT q."id", 'capability', t.code, (row_number() OVER (PARTITION BY q."id" ORDER BY min(t.ord)))::integer
FROM "questions" q, jsonb_array_elements_text(
	CASE WHEN jsonb_typeof(q."route"->'capability_any') = 'array' THEN q."route"->'capability_any' ELSE '[]'::jsonb END
) WITH ORDINALITY AS t(code, ord)
WHERE btrim(t.code) <> ''
GROUP BY q."id", t.code;--> statement-breakpoint
DO $$
DECLARE
	mismatched integer;
BEGIN
	SELECT count(*) INTO mismatched FROM "questions" q
	WHERE q."route" IS DISTINCT FROM (
		CASE WHEN NOT EXISTS (SELECT 1 FROM "question_route_tags" t WHERE t."question_id" = q."id") THEN '{}'::jsonb
		ELSE jsonb_build_object(
			'sector_any', coalesce((SELECT jsonb_agg(t."code" ORDER BY t."position") FROM "question_route_tags" t WHERE t."question_id" = q."id" AND t."kind" = 'sector'), '[]'::jsonb),
			'capability_any', coalesce((SELECT jsonb_agg(t."code" ORDER BY t."position") FROM "question_route_tags" t WHERE t."question_id" = q."id" AND t."kind" = 'capability'), '[]'::jsonb)
		) END
	);
	IF mismatched > 0 THEN
		RAISE EXCEPTION 'Chuyển route câu hỏi thất bại: % câu không dựng lại được đúng JSON cũ', mismatched;
	END IF;
END $$;