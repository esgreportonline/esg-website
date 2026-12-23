CREATE TABLE "learning_practice_criteria" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"task_id" uuid NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"weight" double precision NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "learning_practice_criteria_weight_check" CHECK ("learning_practice_criteria"."weight" >= 0 and "learning_practice_criteria"."weight" <= 100)
);
--> statement-breakpoint
CREATE TABLE "learning_practice_tasks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"release_id" uuid NOT NULL,
	"code" text NOT NULL,
	"level" integer NOT NULL,
	"industry" text NOT NULL,
	"title" text NOT NULL,
	"deliverables" text DEFAULT '' NOT NULL,
	"format" text DEFAULT '' NOT NULL,
	"condition" text DEFAULT '' NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_practice_tasks_industry_check" CHECK ("learning_practice_tasks"."industry" in ('general', 'manufacturing', 'education', 'food', 'hospitality')),
	CONSTRAINT "learning_practice_tasks_level_check" CHECK ("learning_practice_tasks"."level" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "learning_practice_criteria" ADD CONSTRAINT "learning_practice_criteria_task_id_learning_practice_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."learning_practice_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_practice_tasks" ADD CONSTRAINT "learning_practice_tasks_release_id_learning_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."learning_releases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "learning_practice_criteria_task_code_key" ON "learning_practice_criteria" USING btree ("task_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_practice_criteria_task_position_key" ON "learning_practice_criteria" USING btree ("task_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_practice_tasks_release_code_key" ON "learning_practice_tasks" USING btree ("release_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_practice_tasks_release_scope_key" ON "learning_practice_tasks" USING btree ("release_id","level","industry");
--> statement-breakpoint
INSERT INTO "learning_practice_tasks"
  ("release_id", "code", "level", "industry", "title", "deliverables", "format", "condition", "position", "created_at", "updated_at")
SELECT
  r."id",
  t."value"->>'code',
  (t."value"->>'level')::integer,
  t."value"->>'industry',
  coalesce(t."value"->>'title', ''),
  coalesce(t."value"->>'deliverables', ''),
  coalesce(t."value"->>'format', ''),
  coalesce(t."value"->>'condition', ''),
  t."ord"::integer,
  r."created_at",
  r."updated_at"
FROM "learning_releases" r
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(r."config"->'practiceTasks') = 'array' THEN r."config"->'practiceTasks' ELSE '[]'::jsonb END
) WITH ORDINALITY AS t("value", "ord");
--> statement-breakpoint
INSERT INTO "learning_practice_criteria"
  ("task_id", "code", "title", "weight", "required", "description", "position")
SELECT
  pt."id",
  c."value"->>'code',
  coalesce(c."value"->>'title', ''),
  (c."value"->>'weight')::double precision,
  coalesce((c."value"->>'required')::boolean, false),
  coalesce(c."value"->>'description', ''),
  c."ord"::integer
FROM "learning_releases" r
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(r."config"->'practiceTasks') = 'array' THEN r."config"->'practiceTasks' ELSE '[]'::jsonb END
) AS t("value")
JOIN "learning_practice_tasks" pt ON pt."release_id" = r."id" AND pt."code" = t."value"->>'code'
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(t."value"->'criteria') = 'array' THEN t."value"->'criteria' ELSE '[]'::jsonb END
) WITH ORDINALITY AS c("value", "ord");
--> statement-breakpoint
DO $$
DECLARE
  json_tasks integer;
  json_criteria integer;
  json_weight double precision;
  json_required integer;
  table_tasks integer;
  table_criteria integer;
  table_weight double precision;
  table_required integer;
BEGIN
  SELECT count(*) INTO json_tasks
  FROM "learning_releases" r
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(r."config"->'practiceTasks') = 'array' THEN r."config"->'practiceTasks' ELSE '[]'::jsonb END
  ) AS t("value");
  SELECT count(*), coalesce(sum((c."value"->>'weight')::double precision), 0),
         count(*) FILTER (WHERE coalesce((c."value"->>'required')::boolean, false))
  INTO json_criteria, json_weight, json_required
  FROM "learning_releases" r
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(r."config"->'practiceTasks') = 'array' THEN r."config"->'practiceTasks' ELSE '[]'::jsonb END
  ) AS t("value")
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(t."value"->'criteria') = 'array' THEN t."value"->'criteria' ELSE '[]'::jsonb END
  ) AS c("value");
  SELECT count(*) INTO table_tasks FROM "learning_practice_tasks";
  SELECT count(*), coalesce(sum("weight"), 0), count(*) FILTER (WHERE "required")
  INTO table_criteria, table_weight, table_required FROM "learning_practice_criteria";
  IF json_tasks <> table_tasks OR json_criteria <> table_criteria
     OR json_required <> table_required OR abs(json_weight - table_weight) > 0.0001 THEN
    RAISE EXCEPTION 'learning_practice: chuyen du lieu that bai (JSON % bai/% tieu chi/% bat buoc/% trong so, bang % bai/% tieu chi/% bat buoc/% trong so)',
      json_tasks, json_criteria, json_required, json_weight,
      table_tasks, table_criteria, table_required, table_weight;
  END IF;
END $$;
