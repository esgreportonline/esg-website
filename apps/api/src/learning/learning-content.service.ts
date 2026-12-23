import { Inject, Injectable } from "@nestjs/common";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { z } from "zod";

import type { AdminIdentity } from "../admin/admin.types.js";
import { AuditService } from "../audit/audit.service.js";
import { AppError } from "../common/app-error.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  learningAssetFiles,
  learningAssets,
  learningQuestions,
  learningReleases,
  type LearningApproval,
  type LearningConfig,
  type PracticeTask,
} from "../database/schema/index.js";
import {
  LearningAdminService,
  configView,
  type ReleaseConfigView,
  type Tx,
} from "./learning-admin.service.js";
import { loadPracticeTasks, removePracticeTask, replacePracticeTasks, savePracticeTask } from "./practice-tasks.js";
import { buildLearningWorkbook, templateData } from "./learning-workbook.js";
import type {
  bulkQuestionsSchema,
  createAssetSchema,
  createQuestionSchema,
  practiceTaskSchema,
  questionListSchema,
  updateAssetSchema,
  updateConfigSchema,
  updateQuestionSchema,
} from "./learning.schemas.js";

type QuestionRow = typeof learningQuestions.$inferSelect;
type AssetRow = typeof learningAssets.$inferSelect;

export interface QuestionView {
  code: string;
  level: number;
  industry: QuestionRow["industry"];
  cluster: QuestionRow["cluster"];
  domain: QuestionRow["domain"];
  format: QuestionRow["format"];
  topic: string;
  prompt: string;
  options: string[];
  answerKey: number[];
  explanation: string;
  assetCode: string | null;
  requiredStudy: boolean;
  requiredAssetCode: string | null;
  minSeconds: number;
  points: number;
  source: string;
  approval: LearningApproval;
  reviewer: string | null;
  reviewedOn: string | null;
  note: string | null;
  position: number;
}

export interface QuestionSaveResult {
  question: QuestionView;
  approvalReset: boolean;
}

const CONTENT_FIELDS = ["prompt", "options", "answerKey", "explanation"] as const;
const INDUSTRY_NAMES: Readonly<Record<string, string>> = {
  general: "chung",
  manufacturing: "sản xuất",
  education: "giáo dục",
  food: "thực phẩm",
  hospitality: "lưu trú",
};

function view(row: QuestionRow): QuestionView {
  return {
    code: row.code,
    level: row.level,
    industry: row.industry,
    cluster: row.cluster,
    domain: row.domain,
    format: row.format,
    topic: row.topic,
    prompt: row.prompt,
    options: row.options,
    answerKey: row.answerKey,
    explanation: row.explanation,
    assetCode: row.assetCode,
    requiredStudy: row.requiredStudy,
    requiredAssetCode: row.requiredAssetCode,
    minSeconds: row.minSeconds,
    points: row.points,
    source: row.source,
    approval: row.approval,
    reviewer: row.reviewer,
    reviewedOn: row.reviewedOn,
    note: row.note,
    position: row.position,
  };
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function invalid(message: string): AppError {
  return new AppError(400, "invalid_question", message);
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

@Injectable()
export class LearningContentService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(LearningAdminService) private readonly releases: LearningAdminService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async template(): Promise<{ buffer: Buffer; fileName: string }> {
    return { buffer: await buildLearningWorkbook(templateData()), fileName: "mau-noi-dung-hoc.xlsx" };
  }

  async exportRelease(id: string): Promise<{ buffer: Buffer; fileName: string }> {
    const release = await this.releases.requireRelease(id);
    const [questions, assets, practiceTasks] = await Promise.all([
      this.questionRows(id),
      this.assetRows(id),
      loadPracticeTasks(this.db, id),
    ]);
    const buffer = await buildLearningWorkbook({
      contentVersion: release.contentVersion,
      config: release.config,
      practiceTasks,
      assets,
      questions,
    });
    return { buffer, fileName: `noi-dung-hoc-${release.version}.xlsx` };
  }

  async cloneToDraft(
    id: string,
    input: { version?: string | undefined },
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<{ id: string; version: string }> {
    const source = await this.releases.requireRelease(id);
    if (source.status === "draft") {
      throw new AppError(409, "is_draft", "Đây đã là bản nháp.");
    }
    const [existing] = await this.db
      .select({ version: learningReleases.version })
      .from(learningReleases)
      .where(eq(learningReleases.status, "draft"))
      .limit(1);
    if (existing !== undefined) {
      throw new AppError(
        409,
        "draft_exists",
        `Đã có bản nháp ${existing.version}. Hãy xuất bản hoặc xóa bản nháp đó trước khi tạo bản mới.`,
      );
    }
    const version = input.version ?? (await this.releases.nextVersion());
    const [taken] = await this.db
      .select({ id: learningReleases.id })
      .from(learningReleases)
      .where(eq(learningReleases.version, version))
      .limit(1);
    if (taken !== undefined) {
      throw new AppError(409, "version_taken", `Phiên bản ${version} đã tồn tại. Hãy chọn tên khác.`);
    }
    const [questions, assets, practiceTasks] = await Promise.all([
      this.questionRows(id),
      this.assetRowsFull(id),
      loadPracticeTasks(this.db, id),
    ]);
    const clonedConfig = structuredClone(source.config) as LearningConfig & { practiceTasks?: unknown };
    delete clonedConfig.practiceTasks;
    const draftId = await this.db.transaction(async (tx) => {
      const [release] = await tx
        .insert(learningReleases)
        .values({
          version,
          status: "draft",
          config: clonedConfig,
          contentVersion: source.contentVersion,
          note: `Sao chép từ ${source.version}`,
        })
        .returning({ id: learningReleases.id });
      if (release === undefined) {
        throw new Error("Không tạo được bản nháp");
      }
      await replacePracticeTasks(tx, release.id, practiceTasks);
      if (assets.length > 0) {
        const inserted = await tx.insert(learningAssets).values(
          assets.map((asset) => ({
            releaseId: release.id,
            code: asset.code,
            kind: asset.kind,
            title: asset.title,
            description: asset.description,
            durationSeconds: asset.durationSeconds,
            mandatoryPlatform: asset.mandatoryPlatform,
            approval: asset.approval,
            fileId: asset.fileId,
            assetVersion: asset.assetVersion,
          })),
        ).returning({ id: learningAssets.id, code: learningAssets.code });
        const newIds = new Map(inserted.map((row) => [row.code, row.id]));
        const sourceCodes = new Map(assets.map((asset) => [asset.id, asset.code]));
        const localeFiles = await tx
          .select()
          .from(learningAssetFiles)
          .where(inArray(learningAssetFiles.assetId, assets.map((asset) => asset.id)));
        const copies = localeFiles.flatMap((row) => {
          const assetId = newIds.get(sourceCodes.get(row.assetId) ?? "");
          return assetId === undefined
            ? []
            : [{ assetId, locale: row.locale, fileId: row.fileId, durationSeconds: row.durationSeconds }];
        });
        if (copies.length > 0) {
          await tx.insert(learningAssetFiles).values(copies);
        }
      }
      for (let index = 0; index < questions.length; index += 100) {
        await tx.insert(learningQuestions).values(
          questions.slice(index, index + 100).map((question) => ({
            releaseId: release.id,
            ...view(question),
          })),
        );
      }
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.clone",
          entity: "learning_release",
          entityId: release.id,
          meta: { from: source.version, version },
          ip,
        },
        tx,
      );
      return release.id;
    });
    return { id: draftId, version };
  }

  async listQuestions(
    id: string,
    filter: z.infer<typeof questionListSchema>,
  ): Promise<{ questions: QuestionView[] }> {
    await this.releases.requireRelease(id);
    const rows = await this.questionRows(id);
    const needle = (filter.q ?? "").toLowerCase();
    const matches = rows.filter((row) => {
      if (filter.level !== undefined && row.level !== filter.level) {
        return false;
      }
      if (filter.approval !== undefined && row.approval !== filter.approval) {
        return false;
      }
      if (filter.cluster !== undefined && row.cluster !== filter.cluster) {
        return false;
      }
      if (filter.industry !== undefined && row.industry !== filter.industry) {
        return false;
      }
      if (filter.domain === "none" && row.domain !== null) {
        return false;
      }
      if (filter.domain !== undefined && filter.domain !== "none" && row.domain !== filter.domain) {
        return false;
      }
      if (needle === "") {
        return true;
      }
      return `${row.code} ${row.prompt} ${row.topic} ${row.options.join(" ")}`.toLowerCase().includes(needle);
    });
    return { questions: matches.map(view) };
  }

  async updateQuestion(
    id: string,
    code: string,
    patch: z.infer<typeof updateQuestionSchema>,
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<QuestionSaveResult> {
    await this.requireDraft(id);
    const row = await this.requireQuestion(id, code);
    const assets = await this.assetKinds(id);
    const merged = { ...view(row), ...patch } as QuestionView;
    merged.answerKey = [...new Set(merged.answerKey)].sort((a, b) => a - b);
    this.validateQuestion(merged, assets);
    const changedFields = Object.keys(patch).filter(
      (key) => !sameValue(patch[key as keyof typeof patch], view(row)[key as keyof QuestionView]),
    );
    const contentChanged = changedFields.some((field) => (CONTENT_FIELDS as readonly string[]).includes(field));
    const approvalReset = patch.approval === undefined && contentChanged && row.approval === "approved";
    merged.approval = approvalReset ? "pending" : merged.approval;
    const stamp = this.stamp(merged.approval, row, contentChanged, admin);
    const saved = await this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(learningQuestions)
        .set({
          industry: merged.industry,
          domain: merged.domain,
          format: merged.format,
          topic: merged.topic,
          prompt: merged.prompt,
          options: merged.options,
          answerKey: merged.answerKey,
          explanation: merged.explanation,
          assetCode: merged.assetCode,
          requiredStudy: merged.requiredStudy,
          requiredAssetCode: merged.requiredAssetCode,
          minSeconds: merged.minSeconds,
          points: merged.points,
          source: merged.source,
          approval: merged.approval,
          note: merged.note,
          reviewer: stamp.reviewer,
          reviewedOn: stamp.reviewedOn,
        })
        .where(eq(learningQuestions.id, row.id))
        .returning();
      await this.touch(tx, id);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.question_update",
          entity: "learning_release",
          entityId: id,
          meta: { code, fields: changedFields, approvalReset },
          ip,
        },
        tx,
      );
      return updated;
    });
    if (saved === undefined) {
      throw new AppError(404, "not_found", "Không tìm thấy câu hỏi.");
    }
    return { question: view(saved), approvalReset };
  }

  async createQuestion(
    id: string,
    input: z.infer<typeof createQuestionSchema>,
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<QuestionSaveResult> {
    await this.requireDraft(id);
    if (!new RegExp(`^L${input.level}-[A-Z]+-\\d{3}$`).test(input.code)) {
      throw invalid(`Mã câu phải có dạng L${input.level}-ESG-001 hoặc L${input.level}-ERO-001.`);
    }
    const [taken] = await this.db
      .select({ id: learningQuestions.id })
      .from(learningQuestions)
      .where(and(eq(learningQuestions.releaseId, id), eq(learningQuestions.code, input.code)))
      .limit(1);
    if (taken !== undefined) {
      throw new AppError(409, "code_taken", `Mã câu ${input.code} đã tồn tại.`);
    }
    const assets = await this.assetKinds(id);
    const draft: QuestionView = {
      code: input.code,
      level: input.level,
      industry: input.industry ?? "general",
      cluster: input.cluster,
      domain: input.domain ?? null,
      format: input.format ?? "text",
      topic: input.topic ?? "",
      prompt: input.prompt,
      options: input.options,
      answerKey: [...new Set(input.answerKey)].sort((a, b) => a - b),
      explanation: input.explanation ?? "",
      assetCode: input.assetCode ?? null,
      requiredStudy: input.requiredStudy ?? false,
      requiredAssetCode: input.requiredAssetCode ?? null,
      minSeconds: input.minSeconds ?? 0,
      points: input.points ?? 1,
      source: input.source ?? "",
      approval: input.approval ?? "pending",
      reviewer: null,
      reviewedOn: null,
      note: input.note ?? null,
      position: 0,
    };
    this.validateQuestion(draft, assets);
    const stamp = this.stamp(draft.approval, null, true, admin);
    const saved = await this.db.transaction(async (tx) => {
      const [last] = await tx
        .select({ position: sql<number>`coalesce(max(${learningQuestions.position}), 0)::int` })
        .from(learningQuestions)
        .where(eq(learningQuestions.releaseId, id));
      const [created] = await tx
        .insert(learningQuestions)
        .values({
          releaseId: id,
          ...draft,
          reviewer: stamp.reviewer,
          reviewedOn: stamp.reviewedOn,
          position: (last?.position ?? 0) + 1,
        })
        .returning();
      await this.touch(tx, id);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.question_create",
          entity: "learning_release",
          entityId: id,
          meta: { code: input.code },
          ip,
        },
        tx,
      );
      return created;
    });
    if (saved === undefined) {
      throw new Error("Không tạo được câu hỏi");
    }
    return { question: view(saved), approvalReset: false };
  }

  async deleteQuestion(id: string, code: string, admin: AdminIdentity, ip: string | null): Promise<void> {
    await this.requireDraft(id);
    const row = await this.requireQuestion(id, code);
    await this.db.transaction(async (tx) => {
      await tx.delete(learningQuestions).where(eq(learningQuestions.id, row.id));
      await this.touch(tx, id);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.question_delete",
          entity: "learning_release",
          entityId: id,
          meta: { code },
          ip,
        },
        tx,
      );
    });
  }

  async bulkQuestions(
    id: string,
    input: z.infer<typeof bulkQuestionsSchema>,
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<{ updated: number }> {
    await this.requireDraft(id);
    const rows = await this.db
      .select()
      .from(learningQuestions)
      .where(and(eq(learningQuestions.releaseId, id), inArray(learningQuestions.code, input.codes)));
    if (rows.length === 0) {
      throw new AppError(404, "not_found", "Không có câu nào trong danh sách đã chọn.");
    }
    await this.db.transaction(async (tx) => {
      for (const row of rows) {
        const approval = input.approval ?? row.approval;
        const stamp = this.stamp(approval, row, false, admin);
        await tx
          .update(learningQuestions)
          .set({
            approval,
            domain: input.domain === undefined ? row.domain : input.domain,
            reviewer: stamp.reviewer,
            reviewedOn: stamp.reviewedOn,
          })
          .where(eq(learningQuestions.id, row.id));
      }
      await this.touch(tx, id);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.question_bulk",
          entity: "learning_release",
          entityId: id,
          meta: { count: rows.length, approval: input.approval ?? null, domain: input.domain ?? null },
          ip,
        },
        tx,
      );
    });
    return { updated: rows.length };
  }

  async updateAsset(
    id: string,
    code: string,
    patch: z.infer<typeof updateAssetSchema>,
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<void> {
    const release = await this.requireDraft(id);
    const [asset] = await this.db
      .select()
      .from(learningAssets)
      .where(and(eq(learningAssets.releaseId, id), eq(learningAssets.code, code)))
      .limit(1);
    if (asset === undefined) {
      throw new AppError(404, "not_found", "Không có mã học liệu này trong bản nháp.");
    }
    const duration = patch.durationSeconds ?? asset.durationSeconds;
    if (asset.kind === "video" && duration <= 0) {
      throw new AppError(400, "invalid_asset", "Video phải có thời lượng giây lớn hơn 0.");
    }
    await this.db.transaction(async (tx) => {
      await tx
        .update(learningAssets)
        .set({
          title: patch.title ?? asset.title,
          description: patch.description ?? asset.description,
          durationSeconds: asset.kind === "video" ? duration : 0,
          approval: patch.approval ?? asset.approval,
          mandatoryPlatform: patch.mandatoryPlatform ?? asset.mandatoryPlatform,
        })
        .where(eq(learningAssets.id, asset.id));
      if (patch.mandatoryPlatform !== undefined && asset.kind === "video") {
        const list = new Set(release.config.mandatoryVideos);
        if (patch.mandatoryPlatform) {
          list.add(code);
        } else {
          list.delete(code);
        }
        await this.saveConfig(tx, id, { ...release.config, mandatoryVideos: [...list] });
      } else {
        await this.touch(tx, id);
      }
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.asset_update",
          entity: "learning_release",
          entityId: id,
          meta: { code, fields: Object.keys(patch) },
          ip,
        },
        tx,
      );
    });
  }

  async createAsset(
    id: string,
    input: z.infer<typeof createAssetSchema>,
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<void> {
    const release = await this.requireDraft(id);
    const prefix = input.kind === "video" ? "VID-" : "IMG-";
    if (!input.code.startsWith(prefix)) {
      throw new AppError(400, "invalid_asset", `Mã ${input.kind === "video" ? "video" : "ảnh"} phải bắt đầu bằng ${prefix}.`);
    }
    if (input.kind === "video" && input.durationSeconds <= 0) {
      throw new AppError(400, "invalid_asset", "Video phải có thời lượng giây lớn hơn 0.");
    }
    const [taken] = await this.db
      .select({ id: learningAssets.id })
      .from(learningAssets)
      .where(and(eq(learningAssets.releaseId, id), eq(learningAssets.code, input.code)))
      .limit(1);
    if (taken !== undefined) {
      throw new AppError(409, "code_taken", `Mã học liệu ${input.code} đã tồn tại.`);
    }
    await this.db.transaction(async (tx) => {
      await tx.insert(learningAssets).values({
        releaseId: id,
        code: input.code,
        kind: input.kind,
        title: input.title,
        description: input.description,
        durationSeconds: input.kind === "video" ? input.durationSeconds : 0,
        approval: input.approval,
        mandatoryPlatform: input.mandatoryPlatform,
      });
      if (input.kind === "video" && input.mandatoryPlatform) {
        await this.saveConfig(tx, id, {
          ...release.config,
          mandatoryVideos: [...new Set([...release.config.mandatoryVideos, input.code])],
        });
      } else {
        await this.touch(tx, id);
      }
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.asset_create",
          entity: "learning_release",
          entityId: id,
          meta: { code: input.code },
          ip,
        },
        tx,
      );
    });
  }

  async deleteAsset(id: string, code: string, admin: AdminIdentity, ip: string | null): Promise<void> {
    const release = await this.requireDraft(id);
    const [asset] = await this.db
      .select()
      .from(learningAssets)
      .where(and(eq(learningAssets.releaseId, id), eq(learningAssets.code, code)))
      .limit(1);
    if (asset === undefined) {
      throw new AppError(404, "not_found", "Không có mã học liệu này trong bản nháp.");
    }
    const users = await this.db
      .select({ code: learningQuestions.code })
      .from(learningQuestions)
      .where(
        and(
          eq(learningQuestions.releaseId, id),
          sql`(${learningQuestions.assetCode} = ${code} or ${learningQuestions.requiredAssetCode} = ${code})`,
        ),
      )
      .limit(3);
    if (users.length > 0) {
      throw new AppError(
        409,
        "asset_in_use",
        `Không xóa được: ${users.map((item) => item.code).join(", ")} đang dùng học liệu này.`,
      );
    }
    if (release.config.mandatoryVideos.includes(code)) {
      throw new AppError(409, "asset_in_use", "Không xóa được video đang là học liệu bắt buộc. Hãy bỏ bắt buộc trước.");
    }
    await this.db.transaction(async (tx) => {
      const localeFileIds = (
        await tx
          .select({ fileId: learningAssetFiles.fileId })
          .from(learningAssetFiles)
          .where(eq(learningAssetFiles.assetId, asset.id))
      ).map((row) => row.fileId);
      await tx.delete(learningAssets).where(eq(learningAssets.id, asset.id));
      await this.releases.freeUnusedFiles(tx, [...(asset.fileId === null ? [] : [asset.fileId]), ...localeFileIds]);
      await this.touch(tx, id);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.asset_delete",
          entity: "learning_release",
          entityId: id,
          meta: { code },
          ip,
        },
        tx,
      );
    });
  }

  async updateConfig(
    id: string,
    patch: z.infer<typeof updateConfigSchema>,
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<ReleaseConfigView> {
    const release = await this.requireDraft(id);
    const next: LearningConfig = { ...release.config };
    if (patch.openLevels !== undefined) {
      next.openLevels = [...new Set(patch.openLevels)].sort((a, b) => a - b);
    }
    if (patch.overallPassRate !== undefined) {
      next.overallPassRate = patch.overallPassRate;
    }
    if (patch.platformPassRate !== undefined) {
      next.platformPassRate = patch.platformPassRate;
    }
    if (patch.platformScoreShare !== undefined) {
      next.platformScoreShare = patch.platformScoreShare;
    }
    if (patch.retryCooldownHours !== undefined) {
      next.retryCooldownHours = patch.retryCooldownHours;
    }
    if (patch.readActiveSeconds !== undefined) {
      next.readActiveSeconds = patch.readActiveSeconds;
    }
    if (patch.videoCoverageRatio !== undefined) {
      next.videoCoverageRatio = patch.videoCoverageRatio;
    }
    if (patch.videoMaxSpeed !== undefined) {
      next.videoMaxSpeed = patch.videoMaxSpeed;
    }
    if (patch.matrix !== undefined) {
      const matrix = { ...release.config.matrix };
      for (const [level, row] of Object.entries(patch.matrix)) {
        if (row.total !== row.esg + row.platform) {
          throw new AppError(400, "invalid_config", `Level ${level}: tổng câu phải bằng câu ESG cộng câu nền tảng.`);
        }
        matrix[level] = row;
      }
      next.matrix = matrix;
    }
    await this.db.transaction(async (tx) => {
      await this.saveConfig(tx, id, next);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.config_update",
          entity: "learning_release",
          entityId: id,
          meta: { fields: Object.keys(patch) },
          ip,
        },
        tx,
      );
    });
    return configView(next, await loadPracticeTasks(this.db, id));
  }

  async savePractice(
    id: string,
    code: string,
    input: z.infer<typeof practiceTaskSchema>,
    admin: AdminIdentity,
    ip: string | null,
  ): Promise<PracticeTask> {
    await this.requireDraft(id);
    const industry = input.level === 4 ? input.industry : "general";
    if (input.level === 4 && industry === "general") {
      throw new AppError(400, "invalid_task", "Level 4 cần chọn một ngành cụ thể.");
    }
    const total = input.criteria.reduce((sum, item) => sum + item.weight, 0);
    if (Math.abs(total - 100) > 0.01) {
      throw new AppError(400, "invalid_task", `Tổng trọng số các tiêu chí là ${total}, cần bằng 100.`);
    }
    const seen = new Set<string>();
    for (const criterion of input.criteria) {
      if (!criterion.code.startsWith(`${code}-C`)) {
        throw new AppError(400, "invalid_task", `Mã tiêu chí ${criterion.code} phải bắt đầu bằng ${code}-C.`);
      }
      if (seen.has(criterion.code)) {
        throw new AppError(400, "invalid_task", `Mã tiêu chí ${criterion.code} bị trùng.`);
      }
      seen.add(criterion.code);
    }
    const tasks = await loadPracticeTasks(this.db, id);
    const clash = tasks.find((task) => task.code !== code && task.level === input.level && task.industry === industry);
    if (clash !== undefined) {
      throw new AppError(
        409,
        "task_exists",
        `Level ${input.level}${industry === "general" ? "" : ` ngành ${INDUSTRY_NAMES[industry] ?? industry}`} đã có bài ${clash.code}.`,
      );
    }
    const task: PracticeTask = {
      code,
      level: input.level,
      industry,
      title: input.title,
      deliverables: input.deliverables,
      format: input.format,
      condition: input.condition,
      criteria: input.criteria,
    };
    await this.db.transaction(async (tx) => {
      await savePracticeTask(tx, id, task);
      await this.touch(tx, id);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.practice_save",
          entity: "learning_release",
          entityId: id,
          meta: { code },
          ip,
        },
        tx,
      );
    });
    return task;
  }

  async deletePractice(id: string, code: string, admin: AdminIdentity, ip: string | null): Promise<void> {
    await this.requireDraft(id);
    const tasks = await loadPracticeTasks(this.db, id);
    if (!tasks.some((task) => task.code === code)) {
      throw new AppError(404, "not_found", "Không có bài thực hành này trong bản nháp.");
    }
    await this.db.transaction(async (tx) => {
      await removePracticeTask(tx, id, code);
      await this.touch(tx, id);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.practice_delete",
          entity: "learning_release",
          entityId: id,
          meta: { code },
          ip,
        },
        tx,
      );
    });
  }

  private async requireDraft(id: string) {
    const release = await this.releases.requireRelease(id);
    if (release.status !== "draft") {
      throw new AppError(409, "not_draft", "Chỉ sửa được bản nháp. Hãy tạo bản nháp mới từ bản này.");
    }
    return release;
  }

  private async requireQuestion(releaseId: string, code: string): Promise<QuestionRow> {
    const [row] = await this.db
      .select()
      .from(learningQuestions)
      .where(and(eq(learningQuestions.releaseId, releaseId), eq(learningQuestions.code, code)))
      .limit(1);
    if (row === undefined) {
      throw new AppError(404, "not_found", "Không tìm thấy câu hỏi.");
    }
    return row;
  }

  private questionRows(releaseId: string): Promise<QuestionRow[]> {
    return this.db
      .select()
      .from(learningQuestions)
      .where(eq(learningQuestions.releaseId, releaseId))
      .orderBy(asc(learningQuestions.level), asc(learningQuestions.position));
  }

  private assetRowsFull(releaseId: string): Promise<AssetRow[]> {
    return this.db
      .select()
      .from(learningAssets)
      .where(eq(learningAssets.releaseId, releaseId))
      .orderBy(asc(learningAssets.code));
  }

  private assetRows(releaseId: string): Promise<AssetRow[]> {
    return this.assetRowsFull(releaseId);
  }

  private async assetKinds(releaseId: string): Promise<Map<string, string>> {
    const rows = await this.db
      .select({ code: learningAssets.code, kind: learningAssets.kind })
      .from(learningAssets)
      .where(eq(learningAssets.releaseId, releaseId));
    return new Map(rows.map((row) => [row.code, row.kind]));
  }

  private validateQuestion(question: QuestionView, assets: ReadonlyMap<string, string>): void {
    if (question.industry !== "general" && question.level !== 4) {
      throw invalid("Chỉ Level 4 được có câu theo ngành.");
    }
    if (question.answerKey.some((index) => index < 0 || index > 3)) {
      throw invalid("Đáp án đúng phải thuộc A đến D.");
    }
    if (question.assetCode !== null && !assets.has(question.assetCode)) {
      throw invalid(`Mã học liệu ${question.assetCode} không có trong bản nháp.`);
    }
    if ((question.format === "image" || question.format === "video") && question.assetCode === null) {
      throw invalid("Câu dạng hình ảnh hoặc video phải có mã học liệu.");
    }
    if (question.requiredAssetCode !== null) {
      if (!assets.has(question.requiredAssetCode)) {
        throw invalid(`Mã điều kiện học ${question.requiredAssetCode} không có trong bản nháp.`);
      }
      if (assets.get(question.requiredAssetCode) !== "video") {
        throw invalid("Mã điều kiện học phải là một video.");
      }
    }
  }

  private stamp(
    approval: LearningApproval,
    previous: Pick<QuestionRow, "approval" | "reviewer" | "reviewedOn"> | null,
    contentChanged: boolean,
    admin: AdminIdentity,
  ): { reviewer: string | null; reviewedOn: string | null } {
    if (approval !== "approved") {
      return { reviewer: null, reviewedOn: null };
    }
    if (previous?.approval === "approved" && !contentChanged) {
      return { reviewer: previous.reviewer, reviewedOn: previous.reviewedOn };
    }
    return { reviewer: admin.name, reviewedOn: today() };
  }

  private async saveConfig(tx: Tx, id: string, config: LearningConfig): Promise<void> {
    await tx
      .update(learningReleases)
      .set({ config, updatedAt: sql`now()` })
      .where(eq(learningReleases.id, id));
  }

  private async touch(tx: Tx, id: string): Promise<void> {
    await tx.update(learningReleases).set({ updatedAt: sql`now()` }).where(eq(learningReleases.id, id));
  }
}
