import { asc, eq } from "drizzle-orm";

import type { Database } from "../database/client.js";
import {
  learningExamMatrix,
  learningReleaseMandatoryVideos,
  learningReleaseOpenLevels,
  learningReleases,
  type LearningConfig,
  type LearningMatrixRow,
} from "../database/schema/index.js";

type Reader = Pick<Database, "select">;
type Writer = Pick<Database, "select" | "insert" | "delete" | "update">;

export async function loadReleaseConfig(executor: Reader, releaseId: string): Promise<LearningConfig> {
  const [release] = await executor
    .select({
      gateVersion: learningReleases.gateVersion,
      overallPassRate: learningReleases.overallPassRate,
      platformPassRate: learningReleases.platformPassRate,
      platformScoreShare: learningReleases.platformScoreShare,
      videoCoverageRatio: learningReleases.videoCoverageRatio,
      videoMaxSpeed: learningReleases.videoMaxSpeed,
      readActiveSeconds: learningReleases.readActiveSeconds,
      retryCooldownHours: learningReleases.retryCooldownHours,
    })
    .from(learningReleases)
    .where(eq(learningReleases.id, releaseId))
    .limit(1);
  if (release === undefined) {
    throw new Error("Không tìm thấy phiên bản nội dung");
  }
  const levels = await executor
    .select({ level: learningReleaseOpenLevels.level })
    .from(learningReleaseOpenLevels)
    .where(eq(learningReleaseOpenLevels.releaseId, releaseId))
    .orderBy(asc(learningReleaseOpenLevels.level));
  const videos = await executor
    .select({ assetCode: learningReleaseMandatoryVideos.assetCode })
    .from(learningReleaseMandatoryVideos)
    .where(eq(learningReleaseMandatoryVideos.releaseId, releaseId))
    .orderBy(asc(learningReleaseMandatoryVideos.position));
  const rows = await executor
    .select()
    .from(learningExamMatrix)
    .where(eq(learningExamMatrix.releaseId, releaseId))
    .orderBy(asc(learningExamMatrix.level));
  const matrix: Record<string, LearningMatrixRow> = {};
  for (const row of rows) {
    matrix[String(row.level)] = {
      total: row.total,
      esg: row.esg,
      platform: row.platform,
      minutes: row.minutes,
      note: row.note,
    };
  }
  return {
    ...release,
    mandatoryVideos: videos.map((video) => video.assetCode),
    openLevels: levels.map((row) => row.level),
    matrix,
  };
}

export async function writeReleaseConfig(
  executor: Writer,
  releaseId: string,
  config: LearningConfig,
): Promise<void> {
  await executor
    .update(learningReleases)
    .set({
      gateVersion: config.gateVersion,
      overallPassRate: config.overallPassRate,
      platformPassRate: config.platformPassRate,
      platformScoreShare: config.platformScoreShare,
      videoCoverageRatio: config.videoCoverageRatio,
      videoMaxSpeed: config.videoMaxSpeed,
      readActiveSeconds: config.readActiveSeconds,
      retryCooldownHours: config.retryCooldownHours,
      updatedAt: new Date(),
    })
    .where(eq(learningReleases.id, releaseId));

  await executor.delete(learningReleaseOpenLevels).where(eq(learningReleaseOpenLevels.releaseId, releaseId));
  const levels = [...new Set(config.openLevels)].sort((a, b) => a - b);
  if (levels.length > 0) {
    await executor.insert(learningReleaseOpenLevels).values(levels.map((level) => ({ releaseId, level })));
  }

  await executor
    .delete(learningReleaseMandatoryVideos)
    .where(eq(learningReleaseMandatoryVideos.releaseId, releaseId));
  const videos = [...new Set(config.mandatoryVideos)];
  if (videos.length > 0) {
    await executor
      .insert(learningReleaseMandatoryVideos)
      .values(videos.map((assetCode, index) => ({ releaseId, assetCode, position: index + 1 })));
  }

  await executor.delete(learningExamMatrix).where(eq(learningExamMatrix.releaseId, releaseId));
  const entries = Object.entries(config.matrix).sort(([a], [b]) => Number(a) - Number(b));
  if (entries.length > 0) {
    await executor.insert(learningExamMatrix).values(
      entries.map(([level, row]) => ({
        releaseId,
        level: Number(level),
        total: row.total,
        esg: row.esg,
        platform: row.platform,
        minutes: row.minutes,
        note: row.note,
      })),
    );
  }
}
