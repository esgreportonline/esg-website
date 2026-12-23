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
import type { LearningConfig } from "../src/database/schema/index.js";
import {
  loadReleaseConfig,
  writeReleaseConfig,
} from "../src/learning/release-config.js";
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

const BEFORE = "0016_practice_tasks_tables";

const CONFIG: LearningConfig = {
  gateVersion: "ERO-TEST-1",
  overallPassRate: 0.75,
  platformPassRate: 0.7,
  platformScoreShare: 0.25,
  mandatoryVideos: ["VID-B", "VID-A", "VID-C"],
  videoCoverageRatio: 0.9,
  videoMaxSpeed: 1.5,
  readActiveSeconds: 30,
  retryCooldownHours: 6,
  openLevels: [3, 1, 2],
  matrix: {
    "1": { total: 10, esg: 8, platform: 2, minutes: 15, note: "" },
    "2": { total: 20, esg: 15, platform: 5, minutes: 30, note: "Có thực hành" },
  },
};

async function insertLegacy(
  pool: TemporaryDatabase["pool"],
  version: string,
  config: unknown,
): Promise<string> {
  const result = await pool.query(
    "insert into learning_releases (version, status, config) values ($1, 'draft', $2) returning id",
    [version, JSON.stringify(config)],
  );
  return result.rows[0].id as string;
}

async function insertBare(
  pool: TemporaryDatabase["pool"],
  version: string,
): Promise<string> {
  const result = await pool.query(
    "insert into learning_releases (version, status) values ($1, 'draft') returning id",
    [version],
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

describe("chuyển cấu hình học từ learning_releases.config sang cột và bảng riêng", () => {
  it("giữ nguyên ngưỡng, cấp mở, video bắt buộc (đúng thứ tự), ma trận và JSON cũ", async () => {
    await runMigrations(migrated.pool, migrationsUpTo(BEFORE));
    const withConfig = await insertLegacy(migrated.pool, "v1", CONFIG);
    const partial = await insertLegacy(migrated.pool, "v2", {
      openLevels: [1],
    });

    await runMigrations(migrated.pool);

    const migratedDb = createDatabase(migrated.pool);
    const loaded = await loadReleaseConfig(migratedDb, withConfig);
    expect(loaded).toEqual({
      ...CONFIG,
      openLevels: [1, 2, 3],
    });

    const defaults = await loadReleaseConfig(migratedDb, partial);
    expect(defaults.gateVersion).toBe("ERO-ONBOARD-1.0");
    expect(defaults.overallPassRate).toBe(0.8);
    expect(defaults.readActiveSeconds).toBe(45);
    expect(defaults.openLevels).toEqual([1]);
    expect(defaults.mandatoryVideos).toEqual([]);
    expect(defaults.matrix).toEqual({});

    const legacy = await migrated.pool.query(
      "select config->>'gateVersion' as gate from learning_releases where id = $1",
      [withConfig],
    );
    expect(legacy.rows[0]?.gate).toBe("ERO-TEST-1");
  });

  it("hủy migration khi ma trận có tổng câu lệch", async () => {
    const broken = await createTemporaryDatabase();
    try {
      await runMigrations(broken.pool, migrationsUpTo(BEFORE));
      await insertLegacy(broken.pool, "v1", {
        ...CONFIG,
        matrix: {
          "1": { total: 11, esg: 8, platform: 2, minutes: 15, note: "" },
        },
      });
      await expect(runMigrations(broken.pool)).rejects.toThrow();
      const tables = await broken.pool.query(
        "select to_regclass('learning_exam_matrix') as name",
      );
      expect(tables.rows[0]?.name).toBeNull();
    } finally {
      await broken.drop();
    }
  });

  it("hủy migration khi tỉ lệ đạt vượt quá 1", async () => {
    const broken = await createTemporaryDatabase();
    try {
      await runMigrations(broken.pool, migrationsUpTo(BEFORE));
      await insertLegacy(broken.pool, "v1", { ...CONFIG, overallPassRate: 1.5 });
      await expect(runMigrations(broken.pool)).rejects.toThrow();
      const columns = await broken.pool.query(
        "select column_name from information_schema.columns where table_name = 'learning_releases' and column_name = 'overall_pass_rate'",
      );
      expect(columns.rows).toHaveLength(0);
    } finally {
      await broken.drop();
    }
  });
});

describe("kho cấu hình phiên bản", () => {
  it("ghi rồi đọc lại đúng, ghi đè thay vì cộng dồn", async () => {
    const releaseId = await insertBare(fresh.pool, "r1");
    await writeReleaseConfig(db, releaseId, CONFIG);
    expect(await loadReleaseConfig(db, releaseId)).toEqual({
      ...CONFIG,
      openLevels: [1, 2, 3],
    });

    const next: LearningConfig = {
      ...CONFIG,
      openLevels: [5],
      mandatoryVideos: ["VID-Z"],
      matrix: {
        "5": { total: 30, esg: 20, platform: 10, minutes: 45, note: "x" },
      },
      overallPassRate: 0.9,
    };
    await writeReleaseConfig(db, releaseId, next);
    expect(await loadReleaseConfig(db, releaseId)).toEqual(next);
  });

  it("cơ sở dữ liệu chặn giá trị ngoài khoảng", async () => {
    const releaseId = await insertBare(fresh.pool, "r2");
    await expect(
      writeReleaseConfig(db, releaseId, { ...CONFIG, platformScoreShare: 2 }),
    ).rejects.toThrow();
    await expect(
      writeReleaseConfig(db, releaseId, {
        ...CONFIG,
        matrix: {
          "1": { total: 5, esg: 1, platform: 1, minutes: 1, note: "" },
        },
      }),
    ).rejects.toThrow();
  });

  it("xóa phiên bản thì xóa luôn cấp mở, video và ma trận", async () => {
    const releaseId = await insertBare(fresh.pool, "r3");
    await writeReleaseConfig(db, releaseId, CONFIG);
    await fresh.pool.query("delete from learning_releases where id = $1", [
      releaseId,
    ]);
    for (const table of [
      "learning_release_open_levels",
      "learning_release_mandatory_videos",
      "learning_exam_matrix",
    ]) {
      const rows = await fresh.pool.query(
        `select 1 from ${table} where release_id = $1`,
        [releaseId],
      );
      expect(rows.rows).toHaveLength(0);
    }
  });
});
