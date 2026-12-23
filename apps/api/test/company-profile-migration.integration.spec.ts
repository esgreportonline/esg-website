import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MIGRATIONS_FOLDER, runMigrations } from "../src/database/migrate.js";
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from "./helpers/test-database.js";

let migrated: TemporaryDatabase;
const folders: string[] = [];

function migrationsUpTo(lastTag: string): string {
  const folder = mkdtempSync(join(tmpdir(), "esg-mig-"));
  folders.push(folder);
  cpSync(MIGRATIONS_FOLDER, folder, { recursive: true });
  const journalPath = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
    entries: { tag: string }[];
  };
  const last = journal.entries.findIndex((entry) => entry.tag === lastTag);
  journal.entries = journal.entries.slice(0, last + 1);
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

const BEFORE = "0017_release_config_tables";

const FULL = {
  tradingName: "ABC Group",
  legalForm: "Công ty TNHH",
  countries: "Việt Nam; Lào,\nThái Lan",
  sites: "Hà Nội",
  secondarySectors: "retail,education",
  activities: "Sản xuất",
  capabilities: "machinery,cold_chain",
  hasEmployees: "yes",
  hasContractors: "unknown",
  markets: "EU",
  revenueBand: "10-50",
  supplierGroups: "Nguyên liệu",
  downstreamGroups: "Bán lẻ",
  dataLimitations: "Thiếu dữ liệu điện",
  confirmingRole: "Giám đốc",
  industry: "manufacturing",
  address: "1 Lê Lợi",
  reportPeriod: "full_year",
  reportYear: 2025,
  reportScope: "Toàn công ty",
  advisoryNeed: "yes",
  assessmentNeed: "",
};

async function insertCompany(
  pool: TemporaryDatabase["pool"],
  name: string,
  profile: unknown,
): Promise<string> {
  const result = await pool.query(
    "insert into companies (legal_name, profile) values ($1, $2) returning id",
    [name, JSON.stringify(profile)],
  );
  return result.rows[0].id as string;
}

beforeAll(async () => {
  migrated = await createTemporaryDatabase();
});

afterAll(async () => {
  await migrated.drop();
  for (const folder of folders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

describe("chuyển companies.profile sang cột riêng", () => {
  it("giữ nguyên mọi trường, tách danh sách thành mảng và giữ JSON cũ", async () => {
    await runMigrations(migrated.pool, migrationsUpTo(BEFORE));
    const full = await insertCompany(migrated.pool, "Đủ", FULL);
    const sheetLike = await insertCompany(migrated.pool, "Từ Sheet", {
      industry: "education",
      address: "",
      reportPeriod: "full_year",
      reportYear: 2024,
    });
    const empty = await insertCompany(migrated.pool, "Trống", {});

    await runMigrations(migrated.pool);

    const rows = await migrated.pool.query(
      "select * from companies where id = any($1)",
      [[full, sheetLike, empty]],
    );
    const byId = new Map(rows.rows.map((row) => [row.id as string, row]));

    const a = byId.get(full);
    expect(a).toMatchObject({
      trade_name: "ABC Group",
      legal_form: "Công ty TNHH",
      countries: ["Việt Nam", "Lào", "Thái Lan"],
      sites: "Hà Nội",
      secondary_sectors: ["retail", "education"],
      activities: "Sản xuất",
      capabilities: ["machinery", "cold_chain"],
      has_employees: "yes",
      has_contractors: "unknown",
      markets: "EU",
      revenue_band: "10-50",
      supplier_groups: "Nguyên liệu",
      downstream_groups: "Bán lẻ",
      data_limitations: "Thiếu dữ liệu điện",
      confirming_role: "Giám đốc",
      industry: "manufacturing",
      address: "1 Lê Lợi",
      report_period: "full_year",
      report_year: 2025,
      report_scope: "Toàn công ty",
      advisory_need: "yes",
      assessment_need: null,
    });
    expect(a?.profile).toMatchObject({ tradingName: "ABC Group" });

    expect(byId.get(sheetLike)).toMatchObject({
      industry: "education",
      address: null,
      report_year: 2024,
      capabilities: [],
      countries: [],
      trade_name: null,
    });
    expect(byId.get(empty)).toMatchObject({
      industry: null,
      report_year: null,
      capabilities: [],
    });
  });

  it("hủy migration khi giá trị có/không không hợp lệ", async () => {
    const broken = await createTemporaryDatabase();
    try {
      await runMigrations(broken.pool, migrationsUpTo(BEFORE));
      await insertCompany(broken.pool, "Sai", { hasEmployees: "maybe" });
      await expect(runMigrations(broken.pool)).rejects.toThrow();
      const columns = await broken.pool.query(
        "select column_name from information_schema.columns where table_name = 'companies' and column_name = 'has_employees'",
      );
      expect(columns.rows).toHaveLength(0);
    } finally {
      await broken.drop();
    }
  });
});
