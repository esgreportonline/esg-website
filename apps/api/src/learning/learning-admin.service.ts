import { Inject, Injectable } from "@nestjs/common";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";

import { AuditService } from "../audit/audit.service.js";
import { AppError } from "../common/app-error.js";
import { APP_ENV } from "../config/config.constants.js";
import type { AppEnv } from "../config/env.schema.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  files,
  learningAssetFiles,
  learningAssets,
  learningQuestions,
  learningReleases,
} from "../database/schema/index.js";
import type { AdminIdentity } from "../admin/admin.types.js";
import type { UploadedFile } from "../common/uploads.js";
import { FilesService } from "../files/files.service.js";
import { TranslationAdminService, type AdminTranslationList } from "../translation/translation-admin.service.js";
import type { AdminTranslationsQuery } from "../translation/translation.schemas.js";
import { collectReleaseTexts } from "./learning-texts.js";
import { checkPublishable, requiredAssetCodes } from "./check-publish.js";
import { KEPT_ARCHIVED_RELEASES } from "./learning.constants.js";
import type { LearningConfig, PracticeTask, TranslationLocale } from "../database/schema/index.js";
import type { LearningIssue } from "./learning.types.js";
import { loadPracticeTasks, replacePracticeTasks } from "./practice-tasks.js";
import { loadReleaseConfig, writeReleaseConfig } from "./release-config.js";
import { parseLearningWorkbook } from "./parse-learning-workbook.js";

const INSERT_BATCH = 100;

export interface ReleaseSummary {
  id: string;
  version: string;
  status: string;
  contentVersion: string | null;
  note: string | null;
  publishedAt: string | null;
  createdAt: string;
  questionCount: number;
  assetCount: number;
}

export interface ImportOutcome {
  ok: boolean;
  releaseId: string | null;
  issues: LearningIssue[];
  counts: { questions: number; assets: number };
}

export interface ReleaseConfigView {
  openLevels: number[];
  overallPassRate: number;
  platformPassRate: number;
  platformScoreShare: number;
  retryCooldownHours: number;
  readActiveSeconds: number;
  videoCoverageRatio: number;
  videoMaxSpeed: number;
  mandatoryVideos: string[];
  gateVersion: string;
  matrix: LearningConfig["matrix"];
  practiceTasks: PracticeTask[];
}

export interface ReleaseDetail {
  release: ReleaseSummary;
  allowPending: boolean;
  config: ReleaseConfigView;
  levels: {
    level: number;
    total: number;
    approved: number;
    esg: number;
    platform: number;
    withoutDomain: number;
  }[];
  assets: {
    code: string;
    kind: string;
    title: string;
    description: string;
    durationSeconds: number;
    approval: string;
    mandatory: boolean;
    mandatoryPlatform: boolean;
    hasFile: boolean;
    mime: string | null;
    size: number | null;
    studyLevels: number[];
    questionCount: number;
    localeFiles: AssetLocaleFile[];
  }[];
  studyByLevel: { level: number; codes: string[] }[];
  issues: LearningIssue[];
}

export interface AssetLocaleFile {
  locale: TranslationLocale;
  mime: string;
  size: number;
  durationSeconds: number;
}

export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export function configView(config: LearningConfig, practiceTasks: PracticeTask[]): ReleaseConfigView {
  return {
    openLevels: config.openLevels,
    overallPassRate: config.overallPassRate,
    platformPassRate: config.platformPassRate,
    platformScoreShare: config.platformScoreShare,
    retryCooldownHours: config.retryCooldownHours,
    readActiveSeconds: config.readActiveSeconds,
    videoCoverageRatio: config.videoCoverageRatio,
    videoMaxSpeed: config.videoMaxSpeed,
    mandatoryVideos: config.mandatoryVideos,
    gateVersion: config.gateVersion,
    matrix: config.matrix,
    practiceTasks,
  };
}

@Injectable()
export class LearningAdminService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(FilesService) private readonly filesService: FilesService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(APP_ENV) private readonly env: AppEnv,
    @Inject(TranslationAdminService) private readonly translationAdmin: TranslationAdminService,
  ) {}

  async releaseTexts(releaseId: string): Promise<string[]> {
    await this.requireRelease(releaseId);
    const questions = await this.db
      .select({
        prompt: learningQuestions.prompt,
        topic: learningQuestions.topic,
        options: learningQuestions.options,
      })
      .from(learningQuestions)
      .where(eq(learningQuestions.releaseId, releaseId));
    const assets = await this.db
      .select({ title: learningAssets.title, description: learningAssets.description })
      .from(learningAssets)
      .where(eq(learningAssets.releaseId, releaseId));
    return collectReleaseTexts({ questions, assets, practiceTasks: await loadPracticeTasks(this.db, releaseId) });
  }

  async translations(releaseId: string, query: AdminTranslationsQuery): Promise<AdminTranslationList> {
    return this.translationAdmin.listFor(await this.releaseTexts(releaseId), query);
  }

  async list(): Promise<{ releases: ReleaseSummary[] }> {
    const rows = await this.db
      .select({
        id: learningReleases.id,
        version: learningReleases.version,
        status: learningReleases.status,
        contentVersion: learningReleases.contentVersion,
        note: learningReleases.note,
        publishedAt: learningReleases.publishedAt,
        createdAt: learningReleases.createdAt,
        questionCount: sql<number>`(select count(*)::int from learning_questions q where q.release_id = learning_releases.id)`,
        assetCount: sql<number>`(select count(*)::int from learning_assets a where a.release_id = learning_releases.id)`,
      })
      .from(learningReleases)
      .orderBy(desc(learningReleases.createdAt));
    return {
      releases: rows.map((row) => ({
        ...row,
        publishedAt: row.publishedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async importFile(
    buffer: Buffer,
    input: { version?: string | undefined; note?: string | undefined },
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<ImportOutcome> {
    const parsed = await parseLearningWorkbook(buffer);
    const counts = { questions: parsed.questions.length, assets: parsed.assets.length };
    if (parsed.issues.some((issue) => issue.severity === "error")) {
      return { ok: false, releaseId: null, issues: parsed.issues, counts };
    }
    const version = input.version ?? (await this.nextVersion());
    const [taken] = await this.db
      .select({ id: learningReleases.id })
      .from(learningReleases)
      .where(eq(learningReleases.version, version))
      .limit(1);
    if (taken !== undefined) {
      throw new AppError(409, "version_taken", `Phiên bản ${version} đã tồn tại. Hãy chọn tên khác.`);
    }

    const releaseId = await this.db.transaction(async (tx) => {
      const carried = await this.carriedFiles(tx);
      const carriedLocales = await this.carriedLocaleFiles(tx);
      const drafts = await tx
        .select({ id: learningReleases.id })
        .from(learningReleases)
        .where(eq(learningReleases.status, "draft"));
      const oldFileIds = await this.fileIdsOf(
        tx,
        drafts.map((draft) => draft.id),
      );
      if (drafts.length > 0) {
        await tx.delete(learningReleases).where(
          inArray(
            learningReleases.id,
            drafts.map((draft) => draft.id),
          ),
        );
      }
      const [release] = await tx
        .insert(learningReleases)
        .values({
          version,
          status: "draft",
          contentVersion: parsed.contentVersion,
          note: input.note ?? null,
        })
        .returning({ id: learningReleases.id });
      if (release === undefined) {
        throw new Error("Không tạo được bản nháp");
      }
      await writeReleaseConfig(tx, release.id, parsed.config);
      await replacePracticeTasks(tx, release.id, parsed.practiceTasks);
      const assetRows = parsed.assets.map((asset) => ({
        releaseId: release.id,
        ...asset,
        fileId: carried.get(asset.code) ?? null,
      }));
      for (let index = 0; index < assetRows.length; index += INSERT_BATCH) {
        await tx.insert(learningAssets).values(assetRows.slice(index, index + INSERT_BATCH));
      }
      const created = await tx
        .select({ id: learningAssets.id, code: learningAssets.code, kind: learningAssets.kind })
        .from(learningAssets)
        .where(eq(learningAssets.releaseId, release.id));
      const localeRows = created.flatMap((asset) =>
        (carriedLocales.get(asset.code) ?? [])
          .filter((item) => item.kind === asset.kind)
          .map((item) => ({
            assetId: asset.id,
            locale: item.locale,
            fileId: item.fileId,
            durationSeconds: item.durationSeconds,
          })),
      );
      if (localeRows.length > 0) {
        await tx.insert(learningAssetFiles).values(localeRows);
      }
      for (let index = 0; index < parsed.questions.length; index += INSERT_BATCH) {
        await tx.insert(learningQuestions).values(
          parsed.questions.slice(index, index + INSERT_BATCH).map((question) => ({
            releaseId: release.id,
            ...question,
          })),
        );
      }
      await this.freeUnusedFiles(tx, oldFileIds);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.import",
          entity: "learning_release",
          entityId: release.id,
          meta: { version, ...counts },
          ip,
        },
        tx,
      );
      return release.id;
    });
    return { ok: true, releaseId, issues: parsed.issues, counts };
  }

  async detail(id: string): Promise<ReleaseDetail> {
    const release = await this.requireRelease(id);
    const practiceTasks = await loadPracticeTasks(this.db, id);
    const questions = await this.db
      .select()
      .from(learningQuestions)
      .where(eq(learningQuestions.releaseId, id))
      .orderBy(asc(learningQuestions.level), asc(learningQuestions.position));
    const assets = await this.assetsWithFiles(id);
    const summary = (await this.list()).releases.find((item) => item.id === id);
    if (summary === undefined) {
      throw new AppError(404, "not_found", "Không tìm thấy phiên bản.");
    }
    const levels = [1, 2, 3, 4, 5].map((level) => {
      const own = questions.filter((question) => question.level === level);
      return {
        level,
        total: own.length,
        approved: own.filter((question) => question.approval === "approved").length,
        esg: own.filter((question) => question.cluster === "esg").length,
        platform: own.filter((question) => question.cluster === "platform").length,
        withoutDomain: own.filter((question) => question.domain === null).length,
      };
    });
    const allowPending = this.env.LEARNING_ALLOW_PENDING_CONTENT;
    const studyByLevel = [1, 2, 3, 4, 5].map((level) => ({
      level,
      codes: requiredAssetCodes(release.config, questions, level),
    }));
    return {
      release: summary,
      allowPending,
      config: configView(release.config, practiceTasks),
      levels,
      assets: assets.map((asset) => ({
        ...asset,
        studyLevels: studyByLevel.filter((item) => item.codes.includes(asset.code)).map((item) => item.level),
        questionCount: questions.filter(
          (question) => question.assetCode === asset.code || question.requiredAssetCode === asset.code,
        ).length,
      })),
      studyByLevel,
      issues: [...checkPublishable({
        questions,
        assets: assets.map((asset) => ({
          code: asset.code,
          kind: asset.kind as "image" | "video",
          approval: asset.approval,
          hasFile: asset.hasFile,
        })),
        config: release.config,
        practiceTasks,
        allowPending,
      }), ...(await this.translationIssues(id))],
    };
  }

  private async translationIssues(releaseId: string): Promise<LearningIssue[]> {
    const missing = await this.translationAdmin.missingCounts(await this.releaseTexts(releaseId));
    const names = { en: "tiếng Anh", fr: "tiếng Pháp", zh: "tiếng Trung" } as const;
    return (Object.keys(names) as (keyof typeof names)[])
      .filter((locale) => missing[locale] > 0)
      .map((locale) => ({
        severity: "warning",
        tab: "BAN_DICH",
        row: null,
        message: `Còn ${missing[locale]} đoạn chưa có bản dịch ${names[locale]}. Học viên chọn ngôn ngữ này sẽ thấy phần đó bằng tiếng Việt. Vào thẻ Bản dịch để dịch.`,
      }));
  }

  async uploadAsset(
    releaseId: string,
    code: string,
    file: UploadedFile,
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<{ hasFile: true; mime: string; size: number }> {
    const release = await this.requireRelease(releaseId);
    if (release.status !== "draft") {
      throw new AppError(409, "not_draft", "Chỉ tải học liệu lên bản nháp.");
    }
    const [asset] = await this.db
      .select()
      .from(learningAssets)
      .where(and(eq(learningAssets.releaseId, releaseId), eq(learningAssets.code, code)))
      .limit(1);
    if (asset === undefined) {
      throw new AppError(404, "not_found", "Không có mã học liệu này trong bản nháp.");
    }
    const stored = await this.filesService.upload({
      buffer: file.buffer,
      kind: "learning_media",
      ownerUserId: null,
      originalName: file.originalname,
    });
    const isVideo = stored.mime.startsWith("video/");
    if ((asset.kind === "video") !== isVideo) {
      await this.db.transaction((tx) => this.filesService.markDeleted(tx, [stored.id]));
      throw new AppError(
        400,
        "invalid_file",
        asset.kind === "video" ? "Mã này cần tệp video MP4 hoặc WEBM." : "Mã này cần tệp ảnh PNG, JPG hoặc WEBP.",
      );
    }
    await this.db.transaction(async (tx) => {
      await tx.update(learningAssets).set({ fileId: stored.id }).where(eq(learningAssets.id, asset.id));
      await this.filesService.markReferenced(tx, [stored.id]);
      if (asset.fileId !== null) {
        await this.freeUnusedFiles(tx, [asset.fileId]);
      }
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.asset_upload",
          entity: "learning_release",
          entityId: releaseId,
          meta: { code, size: stored.size, mime: stored.mime },
          ip,
        },
        tx,
      );
    });
    return { hasFile: true, mime: stored.mime, size: stored.size };
  }

  async uploadAssetLocale(
    releaseId: string,
    code: string,
    locale: TranslationLocale,
    file: UploadedFile,
    durationSeconds: number,
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<{ locale: TranslationLocale; mime: string; size: number }> {
    const release = await this.requireRelease(releaseId);
    if (release.status !== "draft") {
      throw new AppError(409, "not_draft", "Chỉ tải học liệu lên bản nháp.");
    }
    const [asset] = await this.db
      .select()
      .from(learningAssets)
      .where(and(eq(learningAssets.releaseId, releaseId), eq(learningAssets.code, code)))
      .limit(1);
    if (asset === undefined) {
      throw new AppError(404, "not_found", "Không có mã học liệu này trong bản nháp.");
    }
    const stored = await this.filesService.upload({
      buffer: file.buffer,
      kind: "learning_media",
      ownerUserId: null,
      originalName: file.originalname,
    });
    const isVideo = stored.mime.startsWith("video/");
    if ((asset.kind === "video") !== isVideo) {
      await this.db.transaction((tx) => this.filesService.markDeleted(tx, [stored.id]));
      throw new AppError(
        400,
        "invalid_file",
        asset.kind === "video" ? "Mã này cần tệp video MP4 hoặc WEBM." : "Mã này cần tệp ảnh PNG, JPG hoặc WEBP.",
      );
    }
    const duration = asset.kind === "video" ? Math.max(1, durationSeconds) : 0;
    await this.db.transaction(async (tx) => {
      const [previous] = await tx
        .select({ fileId: learningAssetFiles.fileId })
        .from(learningAssetFiles)
        .where(and(eq(learningAssetFiles.assetId, asset.id), eq(learningAssetFiles.locale, locale)))
        .limit(1);
      await tx
        .insert(learningAssetFiles)
        .values({ assetId: asset.id, locale, fileId: stored.id, durationSeconds: duration })
        .onConflictDoUpdate({
          target: [learningAssetFiles.assetId, learningAssetFiles.locale],
          set: { fileId: stored.id, durationSeconds: duration },
        });
      await this.filesService.markReferenced(tx, [stored.id]);
      if (previous !== undefined) {
        await this.freeUnusedFiles(tx, [previous.fileId]);
      }
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.asset_locale_upload",
          entity: "learning_release",
          entityId: releaseId,
          meta: { code, locale, size: stored.size, mime: stored.mime },
          ip,
        },
        tx,
      );
    });
    return { locale, mime: stored.mime, size: stored.size };
  }

  async removeAssetLocale(
    releaseId: string,
    code: string,
    locale: TranslationLocale,
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<void> {
    const release = await this.requireRelease(releaseId);
    if (release.status !== "draft") {
      throw new AppError(409, "not_draft", "Chỉ sửa học liệu của bản nháp.");
    }
    const [asset] = await this.db
      .select({ id: learningAssets.id })
      .from(learningAssets)
      .where(and(eq(learningAssets.releaseId, releaseId), eq(learningAssets.code, code)))
      .limit(1);
    if (asset === undefined) {
      throw new AppError(404, "not_found", "Không có mã học liệu này trong bản nháp.");
    }
    await this.db.transaction(async (tx) => {
      const [previous] = await tx
        .delete(learningAssetFiles)
        .where(and(eq(learningAssetFiles.assetId, asset.id), eq(learningAssetFiles.locale, locale)))
        .returning({ fileId: learningAssetFiles.fileId });
      if (previous === undefined) {
        throw new AppError(404, "not_found", "Học liệu chưa có tệp riêng cho ngôn ngữ này.");
      }
      await this.freeUnusedFiles(tx, [previous.fileId]);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.asset_locale_remove",
          entity: "learning_release",
          entityId: releaseId,
          meta: { code, locale },
          ip,
        },
        tx,
      );
    });
  }

  async publish(id: string, admin: AdminIdentity, ip: string | null): Promise<{ version: string }> {
    const detail = await this.detail(id);
    if (detail.release.status !== "draft") {
      throw new AppError(409, "not_draft", "Chỉ xuất bản được bản nháp.");
    }
    const errors = detail.issues.filter((issue) => issue.severity === "error");
    if (errors.length > 0) {
      throw new AppError(
        409,
        "not_publishable",
        `Chưa xuất bản được: còn ${errors.length} lỗi. ${errors[0]?.message ?? ""}`.trim(),
      );
    }
    await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select({ id: learningReleases.id })
        .from(learningReleases)
        .where(eq(learningReleases.status, "published"))
        .for("update")
        .limit(1);
      const previousShas = new Map<string, { sha: string | null; version: number }>();
      if (current !== undefined) {
        const rows = await tx
          .select({ code: learningAssets.code, version: learningAssets.assetVersion, sha: files.sha256 })
          .from(learningAssets)
          .leftJoin(files, eq(files.id, learningAssets.fileId))
          .where(eq(learningAssets.releaseId, current.id));
        for (const row of rows) {
          previousShas.set(row.code, { sha: row.sha, version: row.version });
        }
        await tx
          .update(learningReleases)
          .set({ status: "archived" })
          .where(eq(learningReleases.id, current.id));
      }
      const mine = await tx
        .select({ id: learningAssets.id, code: learningAssets.code, sha: files.sha256 })
        .from(learningAssets)
        .leftJoin(files, eq(files.id, learningAssets.fileId))
        .where(eq(learningAssets.releaseId, id));
      for (const asset of mine) {
        const previous = previousShas.get(asset.code);
        const version =
          previous === undefined ? 1 : previous.sha === asset.sha ? previous.version : previous.version + 1;
        await tx.update(learningAssets).set({ assetVersion: version }).where(eq(learningAssets.id, asset.id));
      }
      await tx
        .update(learningReleases)
        .set({ status: "published", publishedAt: sql`now()` })
        .where(eq(learningReleases.id, id));
      await this.compactArchives(tx);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.publish",
          entity: "learning_release",
          entityId: id,
          meta: { version: detail.release.version },
          ip,
        },
        tx,
      );
    });
    return { version: detail.release.version };
  }

  async removeDraft(id: string, admin: AdminIdentity, ip: string | null): Promise<void> {
    const release = await this.requireRelease(id);
    if (release.status !== "draft") {
      throw new AppError(409, "not_draft", "Chỉ xóa được bản nháp.");
    }
    await this.db.transaction(async (tx) => {
      const fileIds = await this.fileIdsOf(tx, [id]);
      await tx.delete(learningReleases).where(eq(learningReleases.id, id));
      await this.freeUnusedFiles(tx, fileIds);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.delete_draft",
          entity: "learning_release",
          entityId: id,
          meta: { version: release.version },
          ip,
        },
        tx,
      );
    });
  }

  async requireRelease(id: string) {
    const [release] = await this.db.select().from(learningReleases).where(eq(learningReleases.id, id)).limit(1);
    if (release === undefined) {
      throw new AppError(404, "not_found", "Không tìm thấy phiên bản.");
    }
    return { ...release, config: await loadReleaseConfig(this.db, id) };
  }

  private async assetsWithFiles(releaseId: string): Promise<Omit<ReleaseDetail["assets"][number], "studyLevels" | "questionCount">[]> {
    const localeRows = await this.db
      .select({
        code: learningAssets.code,
        locale: learningAssetFiles.locale,
        durationSeconds: learningAssetFiles.durationSeconds,
        mime: files.mime,
        size: files.size,
      })
      .from(learningAssetFiles)
      .innerJoin(learningAssets, eq(learningAssets.id, learningAssetFiles.assetId))
      .innerJoin(files, eq(files.id, learningAssetFiles.fileId))
      .where(eq(learningAssets.releaseId, releaseId));
    const config = (await this.requireRelease(releaseId)).config;
    const rows = await this.db
      .select({
        code: learningAssets.code,
        kind: learningAssets.kind,
        title: learningAssets.title,
        description: learningAssets.description,
        durationSeconds: learningAssets.durationSeconds,
        approval: learningAssets.approval,
        mandatoryPlatform: learningAssets.mandatoryPlatform,
        fileId: learningAssets.fileId,
        mime: files.mime,
        size: files.size,
      })
      .from(learningAssets)
      .leftJoin(files, eq(files.id, learningAssets.fileId))
      .where(eq(learningAssets.releaseId, releaseId))
      .orderBy(asc(learningAssets.code));
    return rows.map((row) => ({
      code: row.code,
      kind: row.kind,
      title: row.title,
      description: row.description,
      durationSeconds: row.durationSeconds,
      approval: row.approval,
      mandatory: config.mandatoryVideos.includes(row.code),
      mandatoryPlatform: row.mandatoryPlatform,
      hasFile: row.fileId !== null,
      mime: row.mime,
      size: row.size,
      localeFiles: localeRows
        .filter((item) => item.code === row.code)
        .map((item) => ({ locale: item.locale, mime: item.mime, size: item.size, durationSeconds: item.durationSeconds }))
        .sort((a, b) => a.locale.localeCompare(b.locale)),
    }));
  }

  private async carriedFiles(tx: Tx): Promise<Map<string, string>> {
    const [source] = await tx
      .select({ id: learningReleases.id })
      .from(learningReleases)
      .where(ne(learningReleases.status, "archived"))
      .orderBy(sql`case when ${learningReleases.status} = 'draft' then 0 else 1 end`, desc(learningReleases.createdAt))
      .limit(1);
    const map = new Map<string, string>();
    if (source === undefined) {
      return map;
    }
    const rows = await tx
      .select({ code: learningAssets.code, fileId: learningAssets.fileId })
      .from(learningAssets)
      .where(eq(learningAssets.releaseId, source.id));
    for (const row of rows) {
      if (row.fileId !== null) {
        map.set(row.code, row.fileId);
      }
    }
    return map;
  }

  private async carriedLocaleFiles(
    tx: Tx,
  ): Promise<Map<string, { locale: TranslationLocale; fileId: string; durationSeconds: number; kind: string }[]>> {
    const [source] = await tx
      .select({ id: learningReleases.id })
      .from(learningReleases)
      .where(ne(learningReleases.status, "archived"))
      .orderBy(sql`case when ${learningReleases.status} = 'draft' then 0 else 1 end`, desc(learningReleases.createdAt))
      .limit(1);
    const map = new Map<string, { locale: TranslationLocale; fileId: string; durationSeconds: number; kind: string }[]>();
    if (source === undefined) {
      return map;
    }
    const rows = await tx
      .select({
        code: learningAssets.code,
        kind: learningAssets.kind,
        locale: learningAssetFiles.locale,
        fileId: learningAssetFiles.fileId,
        durationSeconds: learningAssetFiles.durationSeconds,
      })
      .from(learningAssetFiles)
      .innerJoin(learningAssets, eq(learningAssets.id, learningAssetFiles.assetId))
      .where(eq(learningAssets.releaseId, source.id));
    for (const row of rows) {
      map.set(row.code, [...(map.get(row.code) ?? []), row]);
    }
    return map;
  }

  private async fileIdsOf(tx: Tx, releaseIds: readonly string[]): Promise<string[]> {
    if (releaseIds.length === 0) {
      return [];
    }
    const rows = await tx
      .select({ fileId: learningAssets.fileId })
      .from(learningAssets)
      .where(inArray(learningAssets.releaseId, [...releaseIds]));
    const localized = await tx
      .select({ fileId: learningAssetFiles.fileId })
      .from(learningAssetFiles)
      .innerJoin(learningAssets, eq(learningAssets.id, learningAssetFiles.assetId))
      .where(inArray(learningAssets.releaseId, [...releaseIds]));
    return [...rows.map((row) => row.fileId), ...localized.map((row) => row.fileId)].filter(
      (fileId): fileId is string => fileId !== null,
    );
  }

  async freeUnusedFiles(tx: Tx, fileIds: readonly string[]): Promise<void> {
    if (fileIds.length === 0) {
      return;
    }
    const used = await tx
      .select({ fileId: learningAssets.fileId })
      .from(learningAssets)
      .where(inArray(learningAssets.fileId, [...fileIds]));
    const usedLocalized = await tx
      .select({ fileId: learningAssetFiles.fileId })
      .from(learningAssetFiles)
      .where(inArray(learningAssetFiles.fileId, [...fileIds]));
    const usedSet = new Set([...used, ...usedLocalized].map((row) => row.fileId));
    await this.filesService.markDeleted(
      tx,
      fileIds.filter((fileId) => !usedSet.has(fileId)),
    );
  }

  private async compactArchives(tx: Tx): Promise<void> {
    const archived = await tx
      .select({ id: learningReleases.id })
      .from(learningReleases)
      .where(eq(learningReleases.status, "archived"))
      .orderBy(desc(learningReleases.createdAt));
    const old = archived.slice(KEPT_ARCHIVED_RELEASES).map((row) => row.id);
    if (old.length === 0) {
      return;
    }
    const fileIds = await this.fileIdsOf(tx, old);
    await tx
      .delete(learningAssetFiles)
      .where(
        inArray(
          learningAssetFiles.assetId,
          tx.select({ id: learningAssets.id }).from(learningAssets).where(inArray(learningAssets.releaseId, old)),
        ),
      );
    await tx.update(learningAssets).set({ fileId: null }).where(inArray(learningAssets.releaseId, old));
    await this.freeUnusedFiles(tx, fileIds);
  }

  async nextVersion(): Promise<string> {
    const day = new Date().toISOString().slice(0, 10);
    const rows = await this.db
      .select({ version: learningReleases.version })
      .from(learningReleases)
      .where(sql`${learningReleases.version} like ${`${day}-%`}`);
    return `${day}-${rows.length + 1}`;
  }
}

