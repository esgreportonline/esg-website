CREATE TABLE "usage_budgets" (
	"scope" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_budgets_pkey" PRIMARY KEY("scope","subject","window_start"),
	CONSTRAINT "usage_budgets_scope_check" CHECK ("usage_budgets"."scope" in ('translation', 'evidence_review', 'evidence_review_user')),
	CONSTRAINT "usage_budgets_used_check" CHECK ("usage_budgets"."used" >= 0)
);
--> statement-breakpoint
CREATE INDEX "usage_budgets_window_start_idx" ON "usage_budgets" USING btree ("window_start");
--> statement-breakpoint
INSERT INTO "usage_budgets" ("scope", "subject", "window_start", "used", "created_at", "updated_at")
SELECT
  CASE
    WHEN "key" = 'translation:requests|86400' THEN 'translation'
    WHEN "key" = 'evidence-review:requests|86400' THEN 'evidence_review'
    ELSE 'evidence_review_user'
  END,
  CASE
    WHEN "key" LIKE 'evidence-review:user:%|86400' THEN substring("key" from '^evidence-review:user:(.*)\|86400$')
    ELSE ''
  END,
  "window_start",
  "hits",
  "created_at",
  now()
FROM "rate_limits"
WHERE "key" IN ('translation:requests|86400', 'evidence-review:requests|86400')
   OR "key" LIKE 'evidence-review:user:%|86400';
--> statement-breakpoint
DO $$
DECLARE
  source_rows integer;
  source_hits bigint;
  target_rows integer;
  target_used bigint;
BEGIN
  SELECT count(*), coalesce(sum("hits"), 0) INTO source_rows, source_hits
  FROM "rate_limits"
  WHERE "key" IN ('translation:requests|86400', 'evidence-review:requests|86400')
     OR "key" LIKE 'evidence-review:user:%|86400';
  SELECT count(*), coalesce(sum("used"), 0) INTO target_rows, target_used FROM "usage_budgets";
  IF source_rows <> target_rows OR source_hits <> target_used THEN
    RAISE EXCEPTION 'usage_budgets: chuyen du lieu that bai (nguon % dong/% luot, dich % dong/% luot)',
      source_rows, source_hits, target_rows, target_used;
  END IF;
  IF EXISTS (SELECT 1 FROM "usage_budgets" WHERE "scope" = 'evidence_review_user' AND "subject" = '') THEN
    RAISE EXCEPTION 'usage_budgets: thieu ma nguoi dung o bo dem theo nguoi';
  END IF;
END $$;
--> statement-breakpoint
DELETE FROM "rate_limits"
WHERE "key" IN ('translation:requests|86400', 'evidence-review:requests|86400')
   OR "key" LIKE 'evidence-review:user:%|86400'
