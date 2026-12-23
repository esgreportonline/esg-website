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

import { createDatabase } from "../src/database/client.js";
import { MIGRATIONS_FOLDER, runMigrations } from "../src/database/migrate.js";
import { UsageBudgetService } from "../src/usage-budget/usage-budget.service.js";
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from "./helpers/test-database.js";

let database: TemporaryDatabase;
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

const USER_ID = "01a28d1e-7366-7760-a1e4-853ceac84a4e";
const DAY_1 = "2026-12-21T00:00:00Z";
const DAY_2 = "2026-12-22T00:00:00Z";

async function seedCounter(
  key: string,
  windowStart: string,
  hits: number,
): Promise<void> {
  await database.pool.query(
    "insert into rate_limits (key, window_start, hits) values ($1, $2, $3)",
    [key, windowStart, hits],
  );
}

beforeAll(async () => {
  database = await createTemporaryDatabase();
  await runMigrations(
    database.pool,
    migrationsUpTo("0014_achievement_stats_drop_site_stats"),
  );
});

afterAll(async () => {
  await database.drop();
  for (const folder of folders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

describe("tách bộ đếm hạn mức khỏi rate_limits", () => {
  it("chuyển đúng bộ đếm ngân sách và giữ nguyên bộ đếm tần suất thật", async () => {
    await seedCounter("translation:requests|86400", DAY_1, 40);
    await seedCounter("translation:requests|86400", DAY_2, 7);
    await seedCounter("evidence-review:requests|86400", DAY_2, 12);
    await seedCounter(`evidence-review:user:${USER_ID}|86400`, DAY_2, 3);
    await seedCounter("evidence-review:recheck:abc|3600", DAY_2, 2);
    await seedCounter("auth:login:1.2.3.4|900", DAY_2, 5);

    await runMigrations(database.pool);

    const moved = await database.pool.query(
      "select scope, subject, window_start, used from usage_budgets order by scope, subject, window_start",
    );
    expect(moved.rows.map((row) => [row.scope, row.subject, row.used])).toEqual(
      [
        ["evidence_review", "", 12],
        ["evidence_review_user", USER_ID, 3],
        ["translation", "", 40],
        ["translation", "", 7],
      ],
    );

    const remaining = await database.pool.query(
      "select key from rate_limits order by key",
    );
    expect(remaining.rows.map((row) => row.key)).toEqual([
      "auth:login:1.2.3.4|900",
      "evidence-review:recheck:abc|3600",
    ]);
  });

  it("đếm tiếp trên bảng mới và từ chối khi hết hạn mức", async () => {
    const service = new UsageBudgetService(createDatabase(database.pool));
    const now = new Date("2026-12-23T05:00:00Z");
    const rule = {
      scope: "translation" as const,
      limit: 2,
      windowSeconds: 86_400,
    };
    expect((await service.consume(rule, now)).allowed).toBe(true);
    expect((await service.consume(rule, now)).allowed).toBe(true);
    const third = await service.consume(rule, now);
    expect(third.allowed).toBe(false);
    expect(third.used).toBe(3);
    expect(third.retryAfter).toBeGreaterThan(0);

    const perUser = {
      scope: "evidence_review_user" as const,
      subject: USER_ID,
      limit: 1,
      windowSeconds: 86_400,
    };
    expect((await service.consume(perUser, now)).allowed).toBe(true);
    expect((await service.consume(perUser, now)).allowed).toBe(false);
    expect(
      (await service.consume({ ...perUser, subject: "khac" }, now)).allowed,
    ).toBe(true);
  });
});
