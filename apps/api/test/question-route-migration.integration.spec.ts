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

const BEFORE = "0018_company_profile_columns";

async function seedBank(pool: TemporaryDatabase["pool"]): Promise<string> {
  const bank = await pool.query(
    "insert into question_banks (version, status) values ('t1', 'draft') returning id",
  );
  const bankId = bank.rows[0].id as string;
  const group = await pool.query(
    "insert into question_groups (bank_id, code, title, position, track) values ($1, 'G1', 'g', 1, 'sector') returning id",
    [bankId],
  );
  return `${bankId}|${group.rows[0].id as string}`;
}

async function addQuestion(
  pool: TemporaryDatabase["pool"],
  ids: string,
  code: string,
  route: unknown,
): Promise<string> {
  const [bankId, groupId] = ids.split("|");
  const result = await pool.query(
    "insert into questions (bank_id, group_id, code, source, input_type, text, position, declaration_level, route) values ($1, $2, $3, 'MAN', 'TEXT', 't', $4, 'basic', $5) returning id",
    [bankId, groupId, code, Number(code.slice(-1)), JSON.stringify(route)],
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

describe("chuyển questions.route sang question_route_tags", () => {
  it("giữ đúng thứ tự, tách ngành và hoạt động, route rỗng không có thẻ", async () => {
    await runMigrations(migrated.pool, migrationsUpTo(BEFORE));
    const ids = await seedBank(migrated.pool);
    const both = await addQuestion(migrated.pool, ids, "M-001", {
      sector_any: ["MAN"],
      capability_any: ["warehouse", "machinery"],
    });
    const sectorOnly = await addQuestion(migrated.pool, ids, "M-002", {
      sector_any: ["MAN"],
      capability_any: [],
    });
    const all = await addQuestion(migrated.pool, ids, "M-003", {});

    await runMigrations(migrated.pool);

    const tags = await migrated.pool.query(
      "select question_id, kind, code, position from question_route_tags order by question_id, kind, position",
    );
    const of = (id: string) =>
      tags.rows.filter((row) => row.question_id === id).map((row) => `${row.kind}:${row.code}:${row.position}`);
    expect(of(both)).toEqual(["capability:warehouse:1", "capability:machinery:2", "sector:MAN:1"]);
    expect(of(sectorOnly)).toEqual(["sector:MAN:1"]);
    expect(of(all)).toEqual([]);

    const legacy = await migrated.pool.query("select route from questions where id = $1", [both]);
    expect(legacy.rows[0]?.route).toEqual({ sector_any: ["MAN"], capability_any: ["warehouse", "machinery"] });
  });

  it("hủy migration khi route có khóa lạ không dựng lại được", async () => {
    const broken = await createTemporaryDatabase();
    try {
      await runMigrations(broken.pool, migrationsUpTo(BEFORE));
      const ids = await seedBank(broken.pool);
      await addQuestion(broken.pool, ids, "M-001", { sector_any: ["MAN"], capability_any: [], extra: 1 });
      await expect(runMigrations(broken.pool)).rejects.toThrow();
      const tables = await broken.pool.query("select to_regclass('question_route_tags') as name");
      expect(tables.rows[0]?.name).toBeNull();
    } finally {
      await broken.drop();
    }
  });
});
