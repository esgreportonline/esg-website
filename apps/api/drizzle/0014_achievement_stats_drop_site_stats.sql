CREATE TABLE "achievement_stats" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"value" text NOT NULL,
	"label" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "achievement_stats_position_key" ON "achievement_stats" USING btree ("position");
--> statement-breakpoint
INSERT INTO "achievement_stats" ("value", "label", "position", "updated_at")
SELECT btrim(item.elem->>'value'), btrim(item.elem->>'label'), (item.ord - 1)::integer, ss."updated_at"
FROM "site_stats" ss
CROSS JOIN LATERAL jsonb_array_elements(ss."value") WITH ORDINALITY AS item(elem, ord)
WHERE ss."key" = 'achievements'
  AND jsonb_typeof(ss."value") = 'array'
  AND jsonb_typeof(item.elem->'value') = 'string'
  AND jsonb_typeof(item.elem->'label') = 'string'
  AND btrim(item.elem->>'value') <> ''
  AND btrim(item.elem->>'label') <> '';
--> statement-breakpoint
DO $$
DECLARE
  source_count integer;
  moved_count integer;
  unknown_keys text;
BEGIN
  SELECT string_agg("key", ', ') INTO unknown_keys
  FROM "site_stats"
  WHERE "key" NOT IN ('achievements', 'reference-standards', 'featured-clients');
  IF unknown_keys IS NOT NULL THEN
    RAISE EXCEPTION 'site_stats con khoa chua duoc chuyen: %', unknown_keys;
  END IF;

  SELECT count(*)::integer INTO source_count
  FROM "site_stats" ss
  CROSS JOIN LATERAL jsonb_array_elements(ss."value") AS item(elem)
  WHERE ss."key" = 'achievements' AND jsonb_typeof(ss."value") = 'array';
  SELECT count(*)::integer INTO moved_count FROM "achievement_stats";
  IF source_count <> moved_count THEN
    RAISE EXCEPTION 'achievements: % muc trong JSON nhung chi chuyen duoc % muc, can sua du lieu truoc khi migrate', source_count, moved_count;
  END IF;

  IF EXISTS (
    SELECT 1 FROM "site_stats" ss
    WHERE ss."key" = 'reference-standards'
      AND jsonb_typeof(ss."value"->'standards') = 'array'
      AND jsonb_array_length(ss."value"->'standards') > 0
  ) AND NOT EXISTS (SELECT 1 FROM "reference_standards") THEN
    RAISE EXCEPTION 'reference-standards chua duoc chuyen sang bang reference_standards';
  END IF;

  IF EXISTS (
    SELECT 1 FROM "site_stats" ss
    WHERE ss."key" = 'featured-clients'
      AND jsonb_typeof(ss."value"->'tabs') = 'array'
      AND jsonb_array_length(ss."value"->'tabs') > 0
  ) AND NOT EXISTS (SELECT 1 FROM "featured_client_tabs") THEN
    RAISE EXCEPTION 'featured-clients chua duoc chuyen sang bang featured_client_tabs';
  END IF;
END $$;
--> statement-breakpoint
DROP TABLE "site_stats" CASCADE;
