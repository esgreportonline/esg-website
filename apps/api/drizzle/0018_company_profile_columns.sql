ALTER TABLE "companies" ADD COLUMN "industry" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "report_period" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "report_year" integer;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "report_scope" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "advisory_need" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "assessment_need" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "sites" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "activities" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "capabilities" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "has_employees" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "has_contractors" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "markets" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "supplier_groups" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "downstream_groups" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "data_limitations" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "confirming_role" text;--> statement-breakpoint
UPDATE "companies" SET
	"trade_name" = coalesce(nullif(btrim("profile"->>'tradingName'), ''), "trade_name"),
	"legal_form" = coalesce(nullif(btrim("profile"->>'legalForm'), ''), "legal_form"),
	"revenue_band" = coalesce(nullif(btrim("profile"->>'revenueBand'), ''), "revenue_band"),
	"industry" = coalesce(nullif(btrim("profile"->>'industry'), ''), "industry"),
	"address" = coalesce(nullif(btrim("profile"->>'address'), ''), "address"),
	"report_period" = coalesce(nullif(btrim("profile"->>'reportPeriod'), ''), "report_period"),
	"report_scope" = coalesce(nullif(btrim("profile"->>'reportScope'), ''), "report_scope"),
	"advisory_need" = coalesce(nullif(btrim("profile"->>'advisoryNeed'), ''), "advisory_need"),
	"assessment_need" = coalesce(nullif(btrim("profile"->>'assessmentNeed'), ''), "assessment_need"),
	"sites" = coalesce(nullif(btrim("profile"->>'sites'), ''), "sites"),
	"activities" = coalesce(nullif(btrim("profile"->>'activities'), ''), "activities"),
	"has_employees" = coalesce(nullif(btrim("profile"->>'hasEmployees'), ''), "has_employees"),
	"has_contractors" = coalesce(nullif(btrim("profile"->>'hasContractors'), ''), "has_contractors"),
	"markets" = coalesce(nullif(btrim("profile"->>'markets'), ''), "markets"),
	"supplier_groups" = coalesce(nullif(btrim("profile"->>'supplierGroups'), ''), "supplier_groups"),
	"downstream_groups" = coalesce(nullif(btrim("profile"->>'downstreamGroups'), ''), "downstream_groups"),
	"data_limitations" = coalesce(nullif(btrim("profile"->>'dataLimitations'), ''), "data_limitations"),
	"confirming_role" = coalesce(nullif(btrim("profile"->>'confirmingRole'), ''), "confirming_role"),
	"report_year" = CASE WHEN jsonb_typeof("profile"->'reportYear') = 'number' THEN round(("profile"->>'reportYear')::numeric)::integer ELSE "report_year" END,
	"countries" = CASE WHEN btrim(coalesce("profile"->>'countries', '')) <> '' THEN array(SELECT btrim(x) FROM regexp_split_to_table(coalesce("profile"->>'countries', ''), '[,;\n]') AS x WHERE btrim(x) <> '') ELSE "countries" END,
	"secondary_sectors" = CASE WHEN btrim(coalesce("profile"->>'secondarySectors', '')) <> '' THEN array(SELECT btrim(x) FROM regexp_split_to_table(coalesce("profile"->>'secondarySectors', ''), ',') AS x WHERE btrim(x) <> '') ELSE "secondary_sectors" END,
	"capabilities" = array(SELECT btrim(x) FROM regexp_split_to_table(coalesce("profile"->>'capabilities', ''), ',') AS x WHERE btrim(x) <> '')
WHERE "profile" <> '{}'::jsonb;--> statement-breakpoint
DO $$
DECLARE
	mismatched integer;
BEGIN
	SELECT count(*) INTO mismatched FROM "companies" WHERE "profile" <> '{}'::jsonb AND (
		(nullif(btrim("profile"->>'tradingName'), '') IS NOT NULL AND "trade_name" IS DISTINCT FROM nullif(btrim("profile"->>'tradingName'), ''))
		OR (nullif(btrim("profile"->>'legalForm'), '') IS NOT NULL AND "legal_form" IS DISTINCT FROM nullif(btrim("profile"->>'legalForm'), ''))
		OR (nullif(btrim("profile"->>'revenueBand'), '') IS NOT NULL AND "revenue_band" IS DISTINCT FROM nullif(btrim("profile"->>'revenueBand'), ''))
		OR (nullif(btrim("profile"->>'industry'), '') IS NOT NULL AND "industry" IS DISTINCT FROM nullif(btrim("profile"->>'industry'), ''))
		OR (nullif(btrim("profile"->>'address'), '') IS NOT NULL AND "address" IS DISTINCT FROM nullif(btrim("profile"->>'address'), ''))
		OR (nullif(btrim("profile"->>'reportPeriod'), '') IS NOT NULL AND "report_period" IS DISTINCT FROM nullif(btrim("profile"->>'reportPeriod'), ''))
		OR (nullif(btrim("profile"->>'reportScope'), '') IS NOT NULL AND "report_scope" IS DISTINCT FROM nullif(btrim("profile"->>'reportScope'), ''))
		OR (nullif(btrim("profile"->>'advisoryNeed'), '') IS NOT NULL AND "advisory_need" IS DISTINCT FROM nullif(btrim("profile"->>'advisoryNeed'), ''))
		OR (nullif(btrim("profile"->>'assessmentNeed'), '') IS NOT NULL AND "assessment_need" IS DISTINCT FROM nullif(btrim("profile"->>'assessmentNeed'), ''))
		OR (nullif(btrim("profile"->>'sites'), '') IS NOT NULL AND "sites" IS DISTINCT FROM nullif(btrim("profile"->>'sites'), ''))
		OR (nullif(btrim("profile"->>'activities'), '') IS NOT NULL AND "activities" IS DISTINCT FROM nullif(btrim("profile"->>'activities'), ''))
		OR (nullif(btrim("profile"->>'hasEmployees'), '') IS NOT NULL AND "has_employees" IS DISTINCT FROM nullif(btrim("profile"->>'hasEmployees'), ''))
		OR (nullif(btrim("profile"->>'hasContractors'), '') IS NOT NULL AND "has_contractors" IS DISTINCT FROM nullif(btrim("profile"->>'hasContractors'), ''))
		OR (nullif(btrim("profile"->>'markets'), '') IS NOT NULL AND "markets" IS DISTINCT FROM nullif(btrim("profile"->>'markets'), ''))
		OR (nullif(btrim("profile"->>'supplierGroups'), '') IS NOT NULL AND "supplier_groups" IS DISTINCT FROM nullif(btrim("profile"->>'supplierGroups'), ''))
		OR (nullif(btrim("profile"->>'downstreamGroups'), '') IS NOT NULL AND "downstream_groups" IS DISTINCT FROM nullif(btrim("profile"->>'downstreamGroups'), ''))
		OR (nullif(btrim("profile"->>'dataLimitations'), '') IS NOT NULL AND "data_limitations" IS DISTINCT FROM nullif(btrim("profile"->>'dataLimitations'), ''))
		OR (nullif(btrim("profile"->>'confirmingRole'), '') IS NOT NULL AND "confirming_role" IS DISTINCT FROM nullif(btrim("profile"->>'confirmingRole'), ''))
		OR (jsonb_typeof("profile"->'reportYear') = 'number' AND "report_year" IS DISTINCT FROM round(("profile"->>'reportYear')::numeric)::integer)
		OR (btrim(coalesce("profile"->>'countries', '')) <> '' AND "countries" IS DISTINCT FROM array(SELECT btrim(x) FROM regexp_split_to_table(coalesce("profile"->>'countries', ''), '[,;\n]') AS x WHERE btrim(x) <> ''))
		OR (btrim(coalesce("profile"->>'secondarySectors', '')) <> '' AND "secondary_sectors" IS DISTINCT FROM array(SELECT btrim(x) FROM regexp_split_to_table(coalesce("profile"->>'secondarySectors', ''), ',') AS x WHERE btrim(x) <> ''))
		OR ("capabilities" IS DISTINCT FROM array(SELECT btrim(x) FROM regexp_split_to_table(coalesce("profile"->>'capabilities', ''), ',') AS x WHERE btrim(x) <> ''))
	);
	IF mismatched > 0 THEN
		RAISE EXCEPTION 'Chuyển hồ sơ doanh nghiệp thất bại: % dòng lệch giá trị', mismatched;
	END IF;
END $$;--> statement-breakpoint
ALTER TABLE "companies" ADD CONSTRAINT "companies_has_employees_check" CHECK ("companies"."has_employees" in ('yes', 'no', 'unknown'));--> statement-breakpoint
ALTER TABLE "companies" ADD CONSTRAINT "companies_has_contractors_check" CHECK ("companies"."has_contractors" in ('yes', 'no', 'unknown'));