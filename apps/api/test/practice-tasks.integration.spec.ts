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

import { createDatabase, type Database } from "../src/database/client.js";
import { MIGRATIONS_FOLDER, runMigrations } from "../src/database/migrate.js";
import type { PracticeTask } from "../src/database/schema/index.js";
import {
  loadPracticeTask,
  loadPracticeTasks,
  removePracticeTask,
  replacePracticeTasks,
  savePracticeTask,
} from "../src/learning/practice-tasks.js";
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from "./helpers/test-database.js";

let migrated: TemporaryDatabase;
let fresh: TemporaryDatabase;
let db: Database;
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

const BEFORE = "0015_usage_budgets";

const P2: PracticeTask = {
  code: "P2",
  level: 2,
  industry: "general",
  title: "Bài P2",
  deliverables: "Tóm tắt",
  format: "PDF",
  condition: "Đạt 80/100",
  criteria: [
    {
      code: "P2-C1",
      title: "Một",
      weight: 60,
      required: true,
      description: "A",
    },
    {
      code: "P2-C2",
      title: "Hai",
      weight: 40,
      required: false,
      description: "",
    },
  ],
};
const P4: PracticeTask = {
  code: "P4-MAN",
  level: 4,
  industry: "manufacturing",
  title: "Bài ngành",
  deliverables: "",
  format: "",
  condition: "",
  criteria: [
    {
      code: "P4-MAN-C1",
      title: "Duy nhất",
      weight: 100,
      required: true,
      description: "",
    },
  ],
};

const CONFIG = {
  gateVersion: "g",
  overallPassRate: 0.8,
  platformPassRate: 0.8,
  platformScoreShare: 0.2,
  mandatoryVideos: [],
  videoCoverageRatio: 1,
  videoMaxSpeed: 1,
  readActiveSeconds: 45,
  retryCooldownHours: 12,
  openLevels: [1],
  matrix: {},
};

async function insertRelease(
  pool: TemporaryDatabase["pool"],
  version: string,
  practiceTasks: unknown,
): Promise<string> {
  const config =
    practiceTasks === undefined ? CONFIG : { ...CONFIG, practiceTasks };
  const result = await pool.query(
    "insert into learning_releases (version, status, config) values ($1, 'draft', $2) returning id",
    [version, JSON.stringify(config)],
  );
  return result.rows[0].id as string;
}

beforeAll(async () => {
  migrated = await createTemporaryDatabase();
  fresh = await createTemporaryDatabase();
  await runMigrations(fresh.pool);
  db = createDatabase(fresh.pool);
});

afterAll(async () => {
  await migrated.drop();
  await fresh.drop();
  for (const folder of folders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

describe("chuyển bài thực hành từ learning_releases.config sang bảng riêng", () => {
  it("giữ nguyên bài, tiêu chí, thứ tự và giữ cột JSON cũ", async () => {
    await runMigrations(migrated.pool, migrationsUpTo(BEFORE));
    const withTasks = await insertRelease(migrated.pool, "v1", [P4, P2]);
    const without = await insertRelease(migrated.pool, "v2", undefined);
    const empty = await insertRelease(migrated.pool, "v3", []);

    await runMigrations(migrated.pool);

    const migratedDb = createDatabase(migrated.pool);
    expect(await loadPracticeTasks(migratedDb, withTasks)).toEqual([P4, P2]);
    expect(await loadPracticeTasks(migratedDb, without)).toEqual([]);
    expect(await loadPracticeTasks(migratedDb, empty)).toEqual([]);

    const legacy = await migrated.pool.query(
      "select config->'practiceTasks' as tasks from learning_releases where id = $1",
      [withTasks],
    );
    expect(legacy.rows[0]?.tasks).toHaveLength(2);
  });

  it("hủy migration khi hai bài trùng Level và Ngành", async () => {
    const broken = await createTemporaryDatabase();
    try {
      await runMigrations(broken.pool, migrationsUpTo(BEFORE));
      await insertRelease(broken.pool, "v1", [P2, { ...P2, code: "P2B" }]);
      await expect(runMigrations(broken.pool)).rejects.toThrow();
      const tables = await broken.pool.query(
        "select to_regclass('learning_practice_tasks') as name",
      );
      expect(tables.rows[0]?.name).toBeNull();
    } finally {
      await broken.drop();
    }
  });
});

describe("kho bài thực hành", () => {
  it("lưu, đọc, sửa, xóa và sắp xếp theo level", async () => {
    const releaseId = await insertRelease(fresh.pool, "r1", undefined);
    await replacePracticeTasks(db, releaseId, [P4, P2]);
    expect(
      (await loadPracticeTasks(db, releaseId)).map((task) => task.code),
    ).toEqual(["P2", "P4-MAN"]);

    await savePracticeTask(db, releaseId, {
      ...P2,
      title: "Đã sửa",
      criteria: P2.criteria.slice(0, 1),
    });
    const updated = await loadPracticeTask(db, releaseId, 2, "general");
    expect(updated?.title).toBe("Đã sửa");
    expect(updated?.criteria).toHaveLength(1);

    expect(await loadPracticeTask(db, releaseId, 3, "general")).toBeNull();

    await removePracticeTask(db, releaseId, "P2");
    expect(
      (await loadPracticeTasks(db, releaseId)).map((task) => task.code),
    ).toEqual(["P4-MAN"]);
  });

  it("chặn hai bài cùng Level và Ngành, xóa bài theo phiên bản", async () => {
    const releaseId = await insertRelease(fresh.pool, "r2", undefined);
    await expect(
      replacePracticeTasks(db, releaseId, [P2, { ...P2, code: "P2B" }]),
    ).rejects.toThrow();

    await replacePracticeTasks(db, releaseId, [P2]);
    await fresh.pool.query("delete from learning_releases where id = $1", [
      releaseId,
    ]);
    const left = await fresh.pool.query(
      "select count(*)::int as n from learning_practice_tasks where release_id = $1",
      [releaseId],
    );
    expect(left.rows[0]?.n).toBe(0);
    const orphans = await fresh.pool.query(
      "select count(*)::int as n from learning_practice_criteria c left join learning_practice_tasks t on t.id = c.task_id where t.id is null",
    );
    expect(orphans.rows[0]?.n).toBe(0);
  });
});
