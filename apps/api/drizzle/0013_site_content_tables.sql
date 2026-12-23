CREATE TABLE "featured_client_logos" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"code" text NOT NULL,
	"tab_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "featured_client_logos_position_check" CHECK ("featured_client_logos"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "featured_client_tabs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "featured_client_tabs_position_check" CHECK ("featured_client_tabs"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "reference_group_extras" (
	"group_code" text PRIMARY KEY NOT NULL,
	"extra" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reference_group_extras_group_check" CHECK ("reference_group_extras"."group_code" in ('E', 'S', 'G'))
);
--> statement-breakpoint
CREATE TABLE "reference_placements" (
	"placement" text NOT NULL,
	"standard_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reference_placements_pkey" PRIMARY KEY("placement","standard_id"),
	CONSTRAINT "reference_placements_placement_check" CHECK ("reference_placements"."placement" in ('general', 'strip', 'group_e', 'group_s', 'group_g')),
	CONSTRAINT "reference_placements_position_check" CHECK ("reference_placements"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "reference_standard_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"standard_id" uuid NOT NULL,
	"label" text NOT NULL,
	"url" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reference_standard_links_position_check" CHECK ("reference_standard_links"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "reference_standards" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"subtitle" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"logo_file_id" uuid,
	"overview" text DEFAULT '' NOT NULL,
	"scope" text DEFAULT '' NOT NULL,
	"benefits" text DEFAULT '' NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reference_standards_position_check" CHECK ("reference_standards"."position" >= 0)
);
--> statement-breakpoint
ALTER TABLE "featured_client_logos" ADD CONSTRAINT "featured_client_logos_tab_id_featured_client_tabs_id_fk" FOREIGN KEY ("tab_id") REFERENCES "public"."featured_client_tabs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "featured_client_logos" ADD CONSTRAINT "featured_client_logos_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reference_placements" ADD CONSTRAINT "reference_placements_standard_id_reference_standards_id_fk" FOREIGN KEY ("standard_id") REFERENCES "public"."reference_standards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reference_standard_links" ADD CONSTRAINT "reference_standard_links_standard_id_reference_standards_id_fk" FOREIGN KEY ("standard_id") REFERENCES "public"."reference_standards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reference_standards" ADD CONSTRAINT "reference_standards_logo_file_id_files_id_fk" FOREIGN KEY ("logo_file_id") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "featured_client_logos_code_key" ON "featured_client_logos" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "featured_client_logos_tab_position_key" ON "featured_client_logos" USING btree ("tab_id","position");--> statement-breakpoint
CREATE INDEX "featured_client_logos_file_id_idx" ON "featured_client_logos" USING btree ("file_id");--> statement-breakpoint
CREATE UNIQUE INDEX "featured_client_tabs_code_key" ON "featured_client_tabs" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "featured_client_tabs_position_key" ON "featured_client_tabs" USING btree ("position");--> statement-breakpoint
CREATE UNIQUE INDEX "reference_placements_placement_position_key" ON "reference_placements" USING btree ("placement","position");--> statement-breakpoint
CREATE INDEX "reference_placements_standard_id_idx" ON "reference_placements" USING btree ("standard_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reference_standard_links_standard_position_key" ON "reference_standard_links" USING btree ("standard_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "reference_standards_code_key" ON "reference_standards" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "reference_standards_position_key" ON "reference_standards" USING btree ("position");--> statement-breakpoint
CREATE INDEX "reference_standards_logo_file_id_idx" ON "reference_standards" USING btree ("logo_file_id");--> statement-breakpoint
INSERT INTO "reference_standards" ("code", "name", "subtitle", "description", "logo_file_id", "overview", "scope", "benefits", "position")
SELECT s.elem->>'id', s.elem->>'name', coalesce(s.elem->>'subtitle', ''), coalesce(s.elem->>'description', ''), f.id,
  coalesce(s.elem->>'overview', ''), coalesce(s.elem->>'scope', ''), coalesce(s.elem->>'benefits', ''), (s.ord - 1)::integer
FROM "site_stats" ss
CROSS JOIN LATERAL jsonb_array_elements(ss.value->'standards') WITH ORDINALITY AS s(elem, ord)
LEFT JOIN "files" f ON f.id::text = lower(substring(s.elem->>'logoUrl' from '^/api/v1/files/([0-9a-fA-F-]{36})$'))
WHERE ss.key = 'reference-standards' AND jsonb_typeof(ss.value->'standards') = 'array';--> statement-breakpoint
INSERT INTO "reference_standard_links" ("standard_id", "label", "url", "position")
SELECT rs.id, l.elem->>'label', l.elem->>'url', (l.ord - 1)::integer
FROM "site_stats" ss
CROSS JOIN LATERAL jsonb_array_elements(ss.value->'standards') WITH ORDINALITY AS s(elem, ord)
CROSS JOIN LATERAL jsonb_array_elements(coalesce(s.elem->'links', '[]'::jsonb)) WITH ORDINALITY AS l(elem, ord)
JOIN "reference_standards" rs ON rs.code = s.elem->>'id'
WHERE ss.key = 'reference-standards' AND jsonb_typeof(ss.value->'standards') = 'array';--> statement-breakpoint
INSERT INTO "reference_placements" ("placement", "standard_id", "position")
SELECT p.placement, rs.id, (min(p.ord) - 1)::integer
FROM (
  SELECT 'general' AS placement, i.code, i.ord FROM "site_stats" ss
    CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(ss.value->'general', '[]'::jsonb)) WITH ORDINALITY AS i(code, ord) WHERE ss.key = 'reference-standards'
  UNION ALL
  SELECT 'strip', i.code, i.ord FROM "site_stats" ss
    CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(ss.value->'strip', '[]'::jsonb)) WITH ORDINALITY AS i(code, ord) WHERE ss.key = 'reference-standards'
  UNION ALL
  SELECT 'group_e', i.code, i.ord FROM "site_stats" ss
    CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(ss.value->'groups'->'E'->'ids', '[]'::jsonb)) WITH ORDINALITY AS i(code, ord) WHERE ss.key = 'reference-standards'
  UNION ALL
  SELECT 'group_s', i.code, i.ord FROM "site_stats" ss
    CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(ss.value->'groups'->'S'->'ids', '[]'::jsonb)) WITH ORDINALITY AS i(code, ord) WHERE ss.key = 'reference-standards'
  UNION ALL
  SELECT 'group_g', i.code, i.ord FROM "site_stats" ss
    CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(ss.value->'groups'->'G'->'ids', '[]'::jsonb)) WITH ORDINALITY AS i(code, ord) WHERE ss.key = 'reference-standards'
) p
JOIN "reference_standards" rs ON rs.code = p.code
GROUP BY p.placement, rs.id;--> statement-breakpoint
WITH ranked AS (
  SELECT placement, standard_id, (row_number() OVER (PARTITION BY placement ORDER BY position) - 1)::integer AS next_position
  FROM "reference_placements"
)
UPDATE "reference_placements" rp SET "position" = ranked.next_position + 100000
FROM ranked WHERE rp.placement = ranked.placement AND rp.standard_id = ranked.standard_id;--> statement-breakpoint
UPDATE "reference_placements" SET "position" = "position" - 100000;--> statement-breakpoint
INSERT INTO "reference_group_extras" ("group_code", "extra")
SELECT g.code, coalesce(ss.value->'groups'->g.code->>'extra', '')
FROM (VALUES ('E'), ('S'), ('G')) AS g(code)
CROSS JOIN "site_stats" ss WHERE ss.key = 'reference-standards';--> statement-breakpoint
INSERT INTO "featured_client_tabs" ("code", "name", "position")
SELECT t.elem->>'id', t.elem->>'name', (t.ord - 1)::integer
FROM "site_stats" ss
CROSS JOIN LATERAL jsonb_array_elements(ss.value->'tabs') WITH ORDINALITY AS t(elem, ord)
WHERE ss.key = 'featured-clients' AND jsonb_typeof(ss.value->'tabs') = 'array';--> statement-breakpoint
INSERT INTO "featured_client_logos" ("code", "tab_id", "file_id", "name", "position")
SELECT l.elem->>'id', ft.id, f.id, l.elem->>'name', (l.ord - 1)::integer
FROM "site_stats" ss
CROSS JOIN LATERAL jsonb_array_elements(ss.value->'tabs') WITH ORDINALITY AS t(elem, ord)
CROSS JOIN LATERAL jsonb_array_elements(coalesce(t.elem->'logos', '[]'::jsonb)) WITH ORDINALITY AS l(elem, ord)
JOIN "featured_client_tabs" ft ON ft.code = t.elem->>'id'
JOIN "files" f ON f.id::text = lower(substring(l.elem->>'logoUrl' from '^/api/v1/files/([0-9a-fA-F-]{36})$'))
WHERE ss.key = 'featured-clients' AND jsonb_typeof(ss.value->'tabs') = 'array';--> statement-breakpoint
UPDATE "files" SET "deleted_at" = NULL
WHERE "deleted_at" IS NOT NULL
  AND ("id" IN (SELECT "logo_file_id" FROM "reference_standards" WHERE "logo_file_id" IS NOT NULL)
    OR "id" IN (SELECT "file_id" FROM "featured_client_logos"));
