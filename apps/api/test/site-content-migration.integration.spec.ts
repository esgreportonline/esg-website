import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MIGRATIONS_FOLDER, runMigrations } from "../src/database/migrate.js";
import { createTemporaryDatabase, type TemporaryDatabase } from "./helpers/test-database.js";

let database: TemporaryDatabase;
const folders: string[] = [];

function migrationsUpTo(lastTag: string): string {
  const folder = mkdtempSync(join(tmpdir(), "esg-mig-"));
  folders.push(folder);
  cpSync(MIGRATIONS_FOLDER, folder, { recursive: true });
  const journalPath = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as { entries: { tag: string }[] };
  const last = journal.entries.findIndex((entry) => entry.tag === lastTag);
  journal.entries = journal.entries.slice(0, last + 1);
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

const LOGO_A = "01a28d1e-7366-7760-a1e4-853ceac84a4e";
const LOGO_B = "01a28d1e-7366-7760-a1e4-853ceac84a4f";
const LOGO_C = "01a28d1e-7366-7760-a1e4-853ceac84a50";

const BEFORE_0013 = "0012_evidence_reviews";
const THROUGH_0013 = "0013_site_content_tables";

async function insertFile(id: string, deleted: boolean): Promise<void> {
  await database.pool.query(
    `insert into files (id, kind, storage_key, mime, size, sha256, deleted_at)
     values ($1, 'post_image', $2, 'image/png', 10, $3, ${deleted ? "now()" : "null"})`,
    [id, `x/${id}.png`, id.replace(/-/g, "").padEnd(64, "0")],
  );
}

beforeAll(async () => {
  database = await createTemporaryDatabase();
  await runMigrations(database.pool, migrationsUpTo(BEFORE_0013));
});

afterAll(async () => {
  await database.drop();
  for (const folder of folders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

describe("chuyển cấu hình trang từ site_stats sang bảng riêng", () => {
  it("giữ nguyên thứ tự, vị trí hiển thị và logo", async () => {
    await insertFile(LOGO_A, true);
    await insertFile(LOGO_B, false);
    await insertFile(LOGO_C, false);
    const standard = (id: string, logo: string) => ({
      id,
      name: id.toUpperCase(),
      subtitle: "s",
      description: "d",
      logoUrl: logo,
      overview: "o",
      scope: "",
      benefits: "",
      links: [{ label: "L1", url: "https://example.com/1" }, { label: "L2", url: "https://example.com/2" }],
    });
    const references = {
      standards: [standard("gri", `/api/v1/files/${LOGO_A}`), standard("ghg", ""), standard("ifrs", "https://example.com/x.png")],
      general: ["ghg", "gri"],
      strip: ["gri"],
      groups: { E: { ids: ["ifrs", "gri"], extra: "Thêm E" }, S: { ids: [], extra: "" }, G: { ids: ["ghg"], extra: "" } },
    };
    const clients = {
      tabs: [
        {
          id: "tab-b",
          name: "Ngân hàng",
          logos: [
            { id: "l2", name: "B", logoUrl: `/api/v1/files/${LOGO_C}` },
            { id: "l1", name: "A", logoUrl: `/api/v1/files/${LOGO_B}` },
            { id: "l3", name: "Ngoài", logoUrl: "https://example.com/y.png" },
          ],
        },
        { id: "tab-a", name: "Đại học", logos: [] },
      ],
    };
    await database.pool.query("insert into site_stats (key, value) values ('reference-standards', $1), ('featured-clients', $2)", [
      JSON.stringify(references),
      JSON.stringify(clients),
    ]);

    await database.pool.query("insert into site_stats (key, value) values ('achievements', $1)", [
      JSON.stringify([
        { value: "120+", label: "Doanh nghiệp" },
        { value: "50+", label: "Báo cáo" },
      ]),
    ]);

    await runMigrations(database.pool, migrationsUpTo(THROUGH_0013));

    const standards = await database.pool.query<{ code: string; logo: string | null; position: number }>(
      "select code, logo_file_id as logo, position from reference_standards order by position",
    );
    expect(standards.rows.map((row) => row.code)).toEqual(["gri", "ghg", "ifrs"]);
    expect(standards.rows.map((row) => row.logo)).toEqual([LOGO_A, null, null]);

    const links = await database.pool.query<{ label: string }>(
      "select l.label from reference_standard_links l join reference_standards s on s.id = l.standard_id where s.code = 'gri' order by l.position",
    );
    expect(links.rows.map((row) => row.label)).toEqual(["L1", "L2"]);

    const placements = await database.pool.query<{ placement: string; codes: string }>(
      `select p.placement, string_agg(s.code, ',' order by p.position) as codes
       from reference_placements p join reference_standards s on s.id = p.standard_id
       group by p.placement order by p.placement`,
    );
    expect(Object.fromEntries(placements.rows.map((row) => [row.placement, row.codes]))).toEqual({
      general: "ghg,gri",
      strip: "gri",
      group_e: "ifrs,gri",
      group_g: "ghg",
    });

    const extras = await database.pool.query<{ group_code: string; extra: string }>(
      "select group_code, extra from reference_group_extras order by group_code",
    );
    expect(extras.rows).toEqual([
      { group_code: "E", extra: "Thêm E" },
      { group_code: "G", extra: "" },
      { group_code: "S", extra: "" },
    ]);

    const tabs = await database.pool.query<{ code: string }>("select code from featured_client_tabs order by position");
    expect(tabs.rows.map((row) => row.code)).toEqual(["tab-b", "tab-a"]);
    const logos = await database.pool.query<{ code: string; file_id: string }>(
      "select code, file_id from featured_client_logos order by position",
    );
    expect(logos.rows).toEqual([
      { code: "l2", file_id: LOGO_C },
      { code: "l1", file_id: LOGO_B },
    ]);

    const revived = await database.pool.query("select deleted_at from files where id = $1", [LOGO_A]);
    expect(revived.rows[0]?.deleted_at).toBeNull();
    const left = await database.pool.query("select count(*)::int as n from site_stats where key in ('reference-standards','featured-clients')");
    expect(left.rows[0]?.n).toBe(2);

    await runMigrations(database.pool);

    const stats = await database.pool.query<{ value: string; label: string }>(
      "select value, label from achievement_stats order by position",
    );
    expect(stats.rows).toEqual([
      { value: "120+", label: "Doanh nghiệp" },
      { value: "50+", label: "Báo cáo" },
    ]);
    const gone = await database.pool.query("select to_regclass('site_stats') as t");
    expect(gone.rows[0]?.t).toBeNull();
    const kept = await database.pool.query("select count(*)::int as n from reference_standards");
    expect(kept.rows[0]?.n).toBe(3);
  });
});

describe("migration 0014 dừng lại thay vì làm mất dữ liệu", () => {
  it("từ chối khi achievements có mục sai dạng hoặc site_stats có khóa lạ", async () => {
    const other = await createTemporaryDatabase();
    try {
      await runMigrations(other.pool, migrationsUpTo(THROUGH_0013));
      await other.pool.query("insert into site_stats (key, value) values ('achievements', $1)", [
        JSON.stringify([{ value: "1", label: "Hợp lệ" }, { value: "", label: "Thiếu giá trị" }]),
      ]);
      await expect(runMigrations(other.pool)).rejects.toThrow();
      const still = await other.pool.query("select count(*)::int as n from site_stats");
      expect(still.rows[0]?.n).toBe(1);

      await other.pool.query("update site_stats set value = '[]'::jsonb");
      await other.pool.query("insert into site_stats (key, value) values ('khac', '{}'::jsonb)");
      await expect(runMigrations(other.pool)).rejects.toThrow();
    } finally {
      await other.drop();
    }
  });
});
