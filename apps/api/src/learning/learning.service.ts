import { Inject, Injectable } from "@nestjs/common";
import { and, asc, eq, inArray, sql } from "drizzle-orm";

import { AppError } from "../common/app-error.js";
import { loadReleaseConfig } from "./release-config.js";
import type { AuthUser } from "../auth/auth.types.js";
import { APP_ENV } from "../config/config.constants.js";
import type { AppEnv } from "../config/env.schema.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  learningAssetProgress,
  learningAssetFiles,
  learningAssets,
  learningEnrollments,
  learningQuestions,
  learningReleases,
  type LearningConfig,
  type LearningIndustry,
} from "../database/schema/index.js";
import { FilesService, type OpenedFile } from "../files/files.service.js";
import type { ContentLocale } from "./content-locale.js";
import { requiredAssetCodes, type PublishQuestion } from "./check-publish.js";
import {
  creditActive,
  creditBudget,
  creditVideo,
  intervalsLength,
  mergeIntervals,
  readCompleted,
  videoCompleted,
  type Interval,
} from "./progress.js";

export interface CatalogAsset {
  code: string;
  kind: "image" | "video";
  title: string;
  durationSeconds: number;
}

export interface CatalogLevel {
  level: number;
  open: boolean;
  esgQuestions: number;
  platformQuestions: number;
  examQuestions: number;
  examMinutes: number;
  note: string;
  industries: LearningIndustry[];
  requiredAssets: CatalogAsset[];
}

export interface AssetProgress {
  code: string;
  completed: boolean;
  percent: number;
  coverageSeconds: number;
  activeSeconds: number;
}

export interface AssetMeta extends CatalogAsset {
  description: string;
  required: boolean;
  readSeconds: number;
  maxSpeed: number;
  progress: AssetProgress;
  fileUrl: string;
}

export interface CourseView {
  enrollmentId: string;
  level: number;
  industry: LearningIndustry;
  displayName: string;
  open: boolean;
  assets: (CatalogAsset & { progress: AssetProgress })[];
  studyDone: boolean;
}

interface PublishedContext {
  release: { id: string; version: string; config: LearningConfig };
}

function emptyProgress(code: string): AssetProgress {
  return { code, completed: false, percent: 0, coverageSeconds: 0, activeSeconds: 0 };
}

@Injectable()
export class LearningService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(FilesService) private readonly filesService: FilesService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  async catalog(): Promise<{ released: boolean; levels: CatalogLevel[] }> {
    const published = await this.published();
    if (published === null) {
      return { released: false, levels: [] };
    }
    const { release } = published;
    const questions = await this.questionsOf(release.id);
    const assets = await this.assetsOf(release.id);
    const approvedOnly = (question: PublishQuestion): boolean => question.approval === "approved" || this.env.LEARNING_ALLOW_PENDING_CONTENT;
    const levels = [1, 2, 3, 4, 5].map((level): CatalogLevel => {
      const own = questions.filter((question) => question.level === level && approvedOnly(question));
      const matrix = release.config.matrix[String(level)];
      return {
        level,
        open: release.config.openLevels.includes(level),
        esgQuestions: own.filter((question) => question.cluster === "esg").length,
        platformQuestions: own.filter((question) => question.cluster === "platform").length,
        examQuestions: matrix?.total ?? 0,
        examMinutes: matrix?.minutes ?? 0,
        note: matrix?.note ?? "",
        industries: level === 4 ? ["manufacturing", "education", "food", "hospitality"] : [],
        requiredAssets: requiredAssetCodes(release.config, questions, level).flatMap((code) => {
          const asset = assets.get(code);
          return asset === undefined ? [] : [asset];
        }),
      };
    });
    return { released: true, levels };
  }

  async enroll(
    user: AuthUser,
    input: { level: number; industry: LearningIndustry; displayName: string },
  ): Promise<CourseView> {
    const published = await this.requirePublished();
    if ((input.level === 4) !== (input.industry !== "general")) {
      throw new AppError(400, "invalid_request", "Level 4 cần chọn ngành; các cấp khác không chọn ngành.");
    }
    const [row] = await this.db
      .insert(learningEnrollments)
      .values({
        userId: user.userId,
        level: input.level,
        industry: input.industry,
        displayName: input.displayName,
        nameConfirmedAt: sql`now()`,
      })
      .onConflictDoUpdate({
        target: [learningEnrollments.userId, learningEnrollments.level, learningEnrollments.industry],
        set: { displayName: input.displayName, nameConfirmedAt: sql`now()` },
      })
      .returning();
    if (row === undefined) {
      throw new Error("Không ghi được ghi danh");
    }
    const courses = await this.buildCourses(user.userId, published, [row]);
    const course = courses[0];
    if (course === undefined) {
      throw new Error("Không dựng được khóa học");
    }
    return course;
  }

  async myCourses(user: AuthUser): Promise<{ released: boolean; courses: CourseView[] }> {
    const published = await this.published();
    if (published === null) {
      return { released: false, courses: [] };
    }
    const rows = await this.db
      .select()
      .from(learningEnrollments)
      .where(eq(learningEnrollments.userId, user.userId))
      .orderBy(asc(learningEnrollments.level), asc(learningEnrollments.industry));
    return { released: true, courses: await this.buildCourses(user.userId, published, rows) };
  }

  async courseOf(userId: string, enrollmentId: string): Promise<CourseView | null> {
    const published = await this.published();
    if (published === null) {
      return null;
    }
    const [row] = await this.db
      .select()
      .from(learningEnrollments)
      .where(and(eq(learningEnrollments.id, enrollmentId), eq(learningEnrollments.userId, userId)))
      .limit(1);
    if (row === undefined) {
      return null;
    }
    return (await this.buildCourses(userId, published, [row]))[0] ?? null;
  }

  async openAsset(user: AuthUser, code: string, locale: ContentLocale | null = null): Promise<AssetMeta> {
    const published = await this.requirePublished();
    const asset = await this.requireAsset(published.release.id, code);
    const variant = await this.localeVariant(asset.id, locale);
    const now = new Date();
    await this.db
      .insert(learningAssetProgress)
      .values({
        userId: user.userId,
        assetCode: code,
        assetVersion: asset.assetVersion,
        sessionStartedAt: now,
        lastEventAt: now,
      })
      .onConflictDoUpdate({
        target: [learningAssetProgress.userId, learningAssetProgress.assetCode, learningAssetProgress.assetVersion],
        set: { sessionStartedAt: now, lastEventAt: now },
      });
    const progress = await this.progressOf(user.userId, published, [asset]);
    const questions = await this.questionsOf(published.release.id);
    const required = [1, 2, 3, 4, 5].some((level) =>
      requiredAssetCodes(published.release.config, questions, level).includes(code),
    );
    return {
      code,
      kind: asset.kind,
      title: asset.title,
      durationSeconds: asset.kind === "video" && variant !== null ? variant.durationSeconds : asset.durationSeconds,
      description: asset.description,
      required,
      readSeconds: published.release.config.readActiveSeconds,
      maxSpeed: published.release.config.videoMaxSpeed,
      progress: progress.get(code) ?? emptyProgress(code),
      fileUrl: `/api/v1/learning/assets/${encodeURIComponent(code)}/file`,
    };
  }

  async recordProgress(
    user: AuthUser,
    input: {
      assetCode: string;
      segments?: { start: number; end: number; rate: number }[] | undefined;
      activeSeconds?: number | undefined;
    },
    locale: ContentLocale | null = null,
  ): Promise<AssetProgress> {
    const published = await this.requirePublished();
    const asset = await this.requireAsset(published.release.id, input.assetCode);
    const variant = await this.localeVariant(asset.id, locale);
    const duration = asset.kind === "video" && variant !== null ? variant.durationSeconds : asset.durationSeconds;
    const config = published.release.config;
    const now = new Date();
    await this.db.transaction(async (tx) => {
      await tx
        .insert(learningAssetProgress)
        .values({ userId: user.userId, assetCode: asset.code, assetVersion: asset.assetVersion })
        .onConflictDoNothing();
      const [row] = await tx
        .select()
        .from(learningAssetProgress)
        .where(
          and(
            eq(learningAssetProgress.userId, user.userId),
            eq(learningAssetProgress.assetCode, asset.code),
            eq(learningAssetProgress.assetVersion, asset.assetVersion),
          ),
        )
        .for("update")
        .limit(1);
      if (row === undefined) {
        return;
      }
      const budget = creditBudget(row.lastEventAt, now);
      let coverage = row.coverageSeconds;
      let active = row.activeSeconds;
      let intervals: Interval[] = row.intervals.map(([start, end]) => [start ?? 0, end ?? 0] as const);
      if (asset.kind === "video" && input.segments !== undefined) {
        const credit = creditVideo(intervals, input.segments, duration, config.videoMaxSpeed, budget);
        intervals = mergeIntervals(credit.intervals);
        coverage = intervalsLength(intervals);
      }
      if (asset.kind === "image" && input.activeSeconds !== undefined) {
        active += creditActive(input.activeSeconds, budget);
      }
      const done =
        row.completedAt !== null ||
        (asset.kind === "video"
          ? videoCompleted(coverage, duration, config.videoCoverageRatio)
          : readCompleted(active, config.readActiveSeconds));
      await tx
        .update(learningAssetProgress)
        .set({
          intervals: intervals.map(([start, end]) => [start, end]),
          coverageSeconds: coverage,
          activeSeconds: active,
          lastEventAt: now,
          completedAt: done ? (row.completedAt ?? now) : null,
        })
        .where(eq(learningAssetProgress.id, row.id));
    });
    const progress = await this.progressOf(user.userId, published, [asset]);
    return progress.get(asset.code) ?? emptyProgress(asset.code);
  }

  private async localeVariant(
    assetId: string,
    locale: ContentLocale | null,
  ): Promise<{ fileId: string; durationSeconds: number } | null> {
    if (locale === null) {
      return null;
    }
    const [row] = await this.db
      .select({ fileId: learningAssetFiles.fileId, durationSeconds: learningAssetFiles.durationSeconds })
      .from(learningAssetFiles)
      .where(and(eq(learningAssetFiles.assetId, assetId), eq(learningAssetFiles.locale, locale)))
      .limit(1);
    return row ?? null;
  }

  private async resolveFileId(code: string, locale: ContentLocale | null): Promise<string> {
    const published = await this.requirePublished();
    const asset = await this.requireAsset(published.release.id, code);
    const variant = await this.localeVariant(asset.id, locale);
    const fileId = variant?.fileId ?? asset.fileId;
    if (fileId === null) {
      throw new AppError(404, "not_found", "Học liệu chưa có tệp.");
    }
    return fileId;
  }

  async fileVersion(code: string, locale: ContentLocale | null = null): Promise<string> {
    return this.resolveFileId(code, locale);
  }

  async openFile(
    code: string,
    range: { start: number; end: number } | null,
    locale: ContentLocale | null = null,
  ): Promise<OpenedFile & { start: number; end: number }> {
    const fileId = await this.resolveFileId(code, locale);
    const probe = await this.filesService.open(fileId);
    if (probe === null) {
      throw new AppError(404, "not_found", "Học liệu chưa có tệp.");
    }
    const size = probe.size;
    probe.stream.destroy();
    const start = range?.start ?? 0;
    const end = Math.min(range?.end ?? size - 1, size - 1);
    if (start > end || start >= size) {
      throw new AppError(416, "range_not_satisfiable", "Khoảng dữ liệu yêu cầu không hợp lệ.");
    }
    const opened = await this.filesService.openRange(fileId, start, end);
    if (opened === null) {
      throw new AppError(404, "not_found", "Học liệu chưa có tệp.");
    }
    return { ...opened, start, end };
  }

  private async buildCourses(
    userId: string,
    published: PublishedContext,
    enrollments: readonly (typeof learningEnrollments.$inferSelect)[],
  ): Promise<CourseView[]> {
    const questions = await this.questionsOf(published.release.id);
    const assets = await this.assetsOf(published.release.id);
    const rawAssets = await this.rawAssets(published.release.id);
    const progress = await this.progressOf(userId, published, rawAssets);
    return enrollments.map((enrollment) => {
      const codes = requiredAssetCodes(published.release.config, questions, enrollment.level);
      const list = codes.flatMap((code) => {
        const asset = assets.get(code);
        return asset === undefined ? [] : [{ ...asset, progress: progress.get(code) ?? emptyProgress(code) }];
      });
      return {
        enrollmentId: enrollment.id,
        level: enrollment.level,
        industry: enrollment.industry,
        displayName: enrollment.displayName,
        open: published.release.config.openLevels.includes(enrollment.level),
        assets: list,
        studyDone: list.length > 0 && list.every((asset) => asset.progress.completed),
      };
    });
  }

  private async progressOf(
    userId: string,
    published: PublishedContext,
    assets: readonly { code: string; assetVersion: number; kind: "image" | "video"; durationSeconds: number }[],
  ): Promise<Map<string, AssetProgress>> {
    const map = new Map<string, AssetProgress>();
    if (assets.length === 0) {
      return map;
    }
    const rows = await this.db
      .select()
      .from(learningAssetProgress)
      .where(
        and(
          eq(learningAssetProgress.userId, userId),
          inArray(
            learningAssetProgress.assetCode,
            assets.map((asset) => asset.code),
          ),
        ),
      );
    for (const asset of assets) {
      const row = rows.find((item) => item.assetCode === asset.code && item.assetVersion === asset.assetVersion);
      if (row === undefined) {
        continue;
      }
      const percent =
        asset.kind === "video"
          ? asset.durationSeconds > 0
            ? row.coverageSeconds / asset.durationSeconds
            : 0
          : row.activeSeconds / published.release.config.readActiveSeconds;
      map.set(asset.code, {
        code: asset.code,
        completed: row.completedAt !== null,
        percent: row.completedAt !== null ? 100 : Math.min(99, Math.floor(percent * 100)),
        coverageSeconds: Math.round(row.coverageSeconds * 10) / 10,
        activeSeconds: Math.round(row.activeSeconds * 10) / 10,
      });
    }
    return map;
  }

  private async published(): Promise<PublishedContext | null> {
    const [release] = await this.db
      .select({ id: learningReleases.id, version: learningReleases.version })
      .from(learningReleases)
      .where(eq(learningReleases.status, "published"))
      .limit(1);
    if (release === undefined) {
      return null;
    }
    return { release: { ...release, config: await loadReleaseConfig(this.db, release.id) } };
  }

  private async requirePublished(): Promise<PublishedContext> {
    const published = await this.published();
    if (published === null) {
      throw new AppError(404, "not_released", "Nội dung học chưa được mở.");
    }
    return published;
  }

  private async rawAssets(releaseId: string) {
    return this.db.select().from(learningAssets).where(eq(learningAssets.releaseId, releaseId));
  }

  private async requireAsset(releaseId: string, code: string) {
    const [asset] = await this.db
      .select()
      .from(learningAssets)
      .where(and(eq(learningAssets.releaseId, releaseId), eq(learningAssets.code, code)))
      .limit(1);
    if (asset === undefined) {
      throw new AppError(404, "not_found", "Không tìm thấy học liệu.");
    }
    return asset;
  }

  private async assetsOf(releaseId: string): Promise<Map<string, CatalogAsset & { assetVersion: number }>> {
    const rows = await this.rawAssets(releaseId);
    return new Map(
      rows.map((row) => [
        row.code,
        {
          code: row.code,
          kind: row.kind,
          title: row.title,
          durationSeconds: row.durationSeconds,
          assetVersion: row.assetVersion,
        },
      ]),
    );
  }

  private async questionsOf(releaseId: string): Promise<PublishQuestion[]> {
    return this.db
      .select({
        code: learningQuestions.code,
        level: learningQuestions.level,
        industry: learningQuestions.industry,
        cluster: learningQuestions.cluster,
        domain: learningQuestions.domain,
        approval: learningQuestions.approval,
        assetCode: learningQuestions.assetCode,
        requiredAssetCode: learningQuestions.requiredAssetCode,
        requiredStudy: learningQuestions.requiredStudy,
      })
      .from(learningQuestions)
      .where(eq(learningQuestions.releaseId, releaseId));
  }
}
