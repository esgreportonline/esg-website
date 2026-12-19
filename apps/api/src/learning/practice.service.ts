import { Inject, Injectable, Logger } from "@nestjs/common";
import { and, asc, desc, eq, inArray, isNotNull, isNull, notExists, sql } from "drizzle-orm";

import { AuditService } from "../audit/audit.service.js";
import type { AuthUser } from "../auth/auth.types.js";
import { AppError } from "../common/app-error.js";
import type { UploadedFile } from "../common/uploads.js";
import { APP_ENV } from "../config/config.constants.js";
import type { AppEnv } from "../config/env.schema.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  files,
  learningAttempts,
  learningCredentials,
  learningEnrollments,
  learningPracticeFiles,
  learningPracticeReviews,
  learningPracticeSubmissions,
  learningReleases,
  users,
  type LearningIndustry,
  type LearningPracticeDecision,
  type LearningPracticeStatus,
  type PracticeCriterionScore,
  type PracticeTask,
} from "../database/schema/index.js";
import { FilesService, type OpenedFile } from "../files/files.service.js";
import { MailService } from "../mail/mail.service.js";
import { ExamService } from "./exam.service.js";
import {
  LEVEL_NAMES,
  PRACTICE_MAX_FILES,
  PRACTICE_MAX_LINKS,
  PRACTICE_PASS_SCORE,
  PRACTICE_REQUIRED_MIN,
} from "./learning.constants.js";
import { buildScores, normalizeLinks, scorePractice, taskFor, type ScoreInput } from "./practice.js";

export type PracticeState = "certified" | "theory_required" | "can_submit" | "waiting";

export interface PracticeFileView {
  id: string;
  name: string | null;
  mime: string;
  size: number;
}

export interface PracticeReviewView {
  scorePercent: number;
  requiredMet: boolean;
  decision: LearningPracticeDecision;
  comment: string;
  scores: PracticeCriterionScore[];
  reviewedAt: string;
  reviewerName: string;
}

export interface PracticeSubmissionView {
  id: string;
  round: number;
  status: LearningPracticeStatus;
  submittedAt: string;
  summary: string;
  links: string[];
  files: PracticeFileView[];
  review: PracticeReviewView | null;
}

export interface PracticeOverview {
  enrollmentId: string;
  level: number;
  levelName: string;
  industry: LearningIndustry;
  state: PracticeState;
  task: PracticeTask | null;
  passScore: number;
  requiredMin: number;
  credentialId: string | null;
  submissions: PracticeSubmissionView[];
}

export interface PracticeQueueRow {
  id: string;
  email: string | null;
  recipientName: string;
  level: number;
  levelName: string;
  industry: LearningIndustry;
  taskCode: string;
  taskTitle: string;
  round: number;
  status: LearningPracticeStatus;
  submittedAt: string;
  scorePercent: number | null;
  reviewerName: string | null;
}

export interface PracticeDetail extends PracticeQueueRow {
  summary: string;
  links: string[];
  files: PracticeFileView[];
  task: PracticeTask | null;
  review: PracticeReviewView | null;
  history: { id: string; round: number; status: LearningPracticeStatus; submittedAt: string; scorePercent: number | null }[];
}

export interface ReviewInput {
  scores: ScoreInput[];
  comment: string;
  decision: LearningPracticeDecision;
}

type SubmissionRow = typeof learningPracticeSubmissions.$inferSelect;
type Executor = Pick<Database, "select" | "insert" | "update" | "execute">;

const SUMMARY_MIN = 30;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

@Injectable()
export class PracticeService {
  private readonly logger = new Logger("Practice");

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(FilesService) private readonly fileService: FilesService,
    @Inject(ExamService) private readonly exams: ExamService,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  async overview(user: AuthUser, enrollmentId: string): Promise<PracticeOverview> {
    const enrollment = await this.ownedEnrollment(this.db, user.userId, enrollmentId);
    const context = await this.context(this.db, user.userId, enrollment);
    const submissions = context.attemptId === null ? [] : await this.submissionViews(context.attemptId, true);
    return {
      enrollmentId: enrollment.id,
      level: enrollment.level,
      levelName: LEVEL_NAMES[enrollment.level] ?? "",
      industry: enrollment.industry,
      state: context.state,
      task: context.task,
      passScore: PRACTICE_PASS_SCORE,
      requiredMin: PRACTICE_REQUIRED_MIN,
      credentialId: context.credentialId,
      submissions,
    };
  }

  async uploadFile(user: AuthUser, file: UploadedFile): Promise<PracticeFileView> {
    const stored = await this.fileService.upload({
      buffer: file.buffer,
      kind: "practice_file",
      ownerUserId: user.userId,
      originalName: file.originalname,
    });
    return { id: stored.id, name: file.originalname.slice(0, 200), mime: stored.mime, size: stored.size };
  }

  async submit(
    user: AuthUser,
    input: { enrollmentId: string; summary: string; links: string[]; fileIds: string[]; locale: string },
  ): Promise<PracticeSubmissionView> {
    const summary = input.summary.trim();
    if (summary.length < SUMMARY_MIN) {
      throw new AppError(400, "invalid_request", `Phần mô tả bài làm cần ít nhất ${SUMMARY_MIN} ký tự.`);
    }
    const links = normalizeLinks(input.links);
    if (links === null) {
      throw new AppError(400, "invalid_request", "Liên kết phải bắt đầu bằng https:// và không chứa tài khoản.");
    }
    if (links.length > PRACTICE_MAX_LINKS) {
      throw new AppError(400, "invalid_request", `Chỉ đính kèm tối đa ${PRACTICE_MAX_LINKS} liên kết.`);
    }
    const fileIds = [...new Set(input.fileIds)];
    if (fileIds.length > PRACTICE_MAX_FILES) {
      throw new AppError(400, "invalid_request", `Chỉ đính kèm tối đa ${PRACTICE_MAX_FILES} tệp.`);
    }
    if (links.length === 0 && fileIds.length === 0) {
      throw new AppError(400, "invalid_request", "Cần đính kèm ít nhất một tệp hoặc một liên kết sản phẩm.");
    }
    const id = await this.db.transaction(async (tx) => {
      const enrollment = await this.ownedEnrollment(tx, user.userId, input.enrollmentId);
      await tx.execute(sql`select 1 from learning_enrollments where id = ${enrollment.id} for update`);
      const context = await this.context(tx, user.userId, enrollment);
      if (context.state !== "can_submit" || context.task === null || context.attemptId === null) {
        throw new AppError(409, "not_eligible", practiceBlockedMessage(context.state));
      }
      if (fileIds.length > 0) {
        const rows = await tx
          .select({ id: files.id })
          .from(files)
          .where(
            and(
              inArray(files.id, fileIds),
              eq(files.kind, "practice_file"),
              eq(files.ownerUserId, user.userId),
              isNull(files.referencedAt),
              isNull(files.deletedAt),
            ),
          );
        if (rows.length !== fileIds.length) {
          throw new AppError(400, "invalid_request", "Có tệp đính kèm không hợp lệ hoặc đã được dùng.");
        }
      }
      const [counted] = await tx
        .select({ total: sql<number>`count(*)::int` })
        .from(learningPracticeSubmissions)
        .where(eq(learningPracticeSubmissions.attemptId, context.attemptId));
      const releaseId = context.releaseId;
      const [row] = await tx
        .insert(learningPracticeSubmissions)
        .values({
          userId: user.userId,
          enrollmentId: enrollment.id,
          attemptId: context.attemptId,
          releaseId,
          level: enrollment.level,
          industry: enrollment.industry,
          taskCode: context.task.code,
          taskTitle: context.task.title,
          round: (counted?.total ?? 0) + 1,
          summary,
          links,
          locale: ["vi", "en", "fr", "zh"].includes(input.locale) ? input.locale : "vi",
        })
        .returning({ id: learningPracticeSubmissions.id });
      if (row === undefined) {
        throw new Error("Không ghi được bài nộp");
      }
      if (fileIds.length > 0) {
        await tx.insert(learningPracticeFiles).values(fileIds.map((fileId) => ({ submissionId: row.id, fileId })));
        await this.fileService.markReferenced(tx, fileIds);
      }
      await this.audit.record(
        {
          actorType: "user",
          actorId: user.userId,
          action: "learning.practice.submitted",
          entity: "learning_practice_submission",
          entityId: row.id,
          meta: { taskCode: context.task.code, level: enrollment.level },
        },
        tx,
      );
      return row.id;
    });
    const [view] = await this.viewsOf([id], true);
    if (view === undefined) {
      throw new Error("Không đọc lại được bài nộp");
    }
    return view;
  }

  async openOwnFile(user: AuthUser, submissionId: string, fileId: string): Promise<OpenedFile> {
    const [row] = await this.db
      .select({ id: learningPracticeSubmissions.id })
      .from(learningPracticeSubmissions)
      .where(and(eq(learningPracticeSubmissions.id, submissionId), eq(learningPracticeSubmissions.userId, user.userId)))
      .limit(1);
    if (row === undefined) {
      throw notFound();
    }
    return this.openFile(submissionId, fileId);
  }

  async openFile(submissionId: string, fileId: string): Promise<OpenedFile> {
    const [link] = await this.db
      .select({ id: learningPracticeFiles.id })
      .from(learningPracticeFiles)
      .where(and(eq(learningPracticeFiles.submissionId, submissionId), eq(learningPracticeFiles.fileId, fileId)))
      .limit(1);
    if (link === undefined) {
      throw notFound();
    }
    const opened = await this.fileService.open(fileId);
    if (opened === null) {
      throw notFound();
    }
    return opened;
  }

  async queue(filter: { status?: LearningPracticeStatus | undefined; q?: string | undefined }): Promise<{
    items: PracticeQueueRow[];
    counts: Record<LearningPracticeStatus, number>;
  }> {
    const conditions = [];
    if (filter.status !== undefined) {
      conditions.push(eq(learningPracticeSubmissions.status, filter.status));
    }
    if (filter.q !== undefined && filter.q !== "") {
      const pattern = `%${filter.q.replace(/[%_\\]/g, "\\$&")}%`;
      conditions.push(
        sql`(${users.email} ilike ${pattern} or ${learningEnrollments.displayName} ilike ${pattern} or ${learningPracticeSubmissions.taskCode} ilike ${pattern})`,
      );
    }
    const rows = await this.db
      .select({
        sub: learningPracticeSubmissions,
        email: sql<string>`case when ${users.guest} then '(chưa xác nhận email)' else ${users.email} end`,
        recipientName: learningEnrollments.displayName,
        scorePercent: learningPracticeReviews.scorePercent,
        reviewerName: learningPracticeReviews.reviewerName,
      })
      .from(learningPracticeSubmissions)
      .innerJoin(users, eq(users.id, learningPracticeSubmissions.userId))
      .innerJoin(learningEnrollments, eq(learningEnrollments.id, learningPracticeSubmissions.enrollmentId))
      .leftJoin(learningPracticeReviews, eq(learningPracticeReviews.submissionId, learningPracticeSubmissions.id))
      .where(conditions.length === 0 ? undefined : and(...conditions))
      .orderBy(
        sql`case when ${learningPracticeSubmissions.status} = 'submitted' then 0 else 1 end`,
        asc(sql`case when ${learningPracticeSubmissions.status} = 'submitted' then ${learningPracticeSubmissions.submittedAt} end`),
        desc(learningPracticeSubmissions.submittedAt),
      )
      .limit(200);
    const countRows = await this.db
      .select({ status: learningPracticeSubmissions.status, total: sql<number>`count(*)::int` })
      .from(learningPracticeSubmissions)
      .groupBy(learningPracticeSubmissions.status);
    const counts: Record<LearningPracticeStatus, number> = { submitted: 0, revision: 0, approved: 0, rejected: 0 };
    for (const row of countRows) {
      counts[row.status] = row.total;
    }
    return {
      items: rows.map((row) => ({
        id: row.sub.id,
        email: row.email,
        recipientName: row.recipientName,
        level: row.sub.level,
        levelName: LEVEL_NAMES[row.sub.level] ?? "",
        industry: row.sub.industry,
        taskCode: row.sub.taskCode,
        taskTitle: row.sub.taskTitle,
        round: row.sub.round,
        status: row.sub.status,
        submittedAt: row.sub.submittedAt.toISOString(),
        scorePercent: row.scorePercent === null ? null : round1(row.scorePercent),
        reviewerName: row.reviewerName,
      })),
      counts,
    };
  }

  async detail(id: string): Promise<PracticeDetail> {
    const [row] = await this.db
      .select({ sub: learningPracticeSubmissions, email: sql<string>`case when ${users.guest} then '(chưa xác nhận email)' else ${users.email} end`, recipientName: learningEnrollments.displayName })
      .from(learningPracticeSubmissions)
      .innerJoin(users, eq(users.id, learningPracticeSubmissions.userId))
      .innerJoin(learningEnrollments, eq(learningEnrollments.id, learningPracticeSubmissions.enrollmentId))
      .where(eq(learningPracticeSubmissions.id, id))
      .limit(1);
    if (row === undefined) {
      throw notFound();
    }
    const [view] = await this.viewsOf([id], true);
    if (view === undefined) {
      throw notFound();
    }
    const config = await this.configOf(this.db, row.sub.releaseId);
    const history = await this.db
      .select({
        id: learningPracticeSubmissions.id,
        round: learningPracticeSubmissions.round,
        status: learningPracticeSubmissions.status,
        submittedAt: learningPracticeSubmissions.submittedAt,
        scorePercent: learningPracticeReviews.scorePercent,
      })
      .from(learningPracticeSubmissions)
      .leftJoin(learningPracticeReviews, eq(learningPracticeReviews.submissionId, learningPracticeSubmissions.id))
      .where(eq(learningPracticeSubmissions.attemptId, row.sub.attemptId))
      .orderBy(asc(learningPracticeSubmissions.round));
    return {
      id: row.sub.id,
      email: row.email,
      recipientName: row.recipientName,
      level: row.sub.level,
      levelName: LEVEL_NAMES[row.sub.level] ?? "",
      industry: row.sub.industry,
      taskCode: row.sub.taskCode,
      taskTitle: row.sub.taskTitle,
      round: row.sub.round,
      status: row.sub.status,
      submittedAt: row.sub.submittedAt.toISOString(),
      scorePercent: view.review === null ? null : round1(view.review.scorePercent),
      reviewerName: view.review?.reviewerName ?? null,
      summary: view.summary,
      links: view.links,
      files: view.files,
      task: taskFor(config, row.sub.level, row.sub.industry),
      review: view.review,
      history: history.map((item) => ({
        id: item.id,
        round: item.round,
        status: item.status,
        submittedAt: item.submittedAt.toISOString(),
        scorePercent: item.scorePercent === null ? null : round1(item.scorePercent),
      })),
    };
  }

  async review(
    id: string,
    input: ReviewInput,
    admin: { adminId: string; name: string; email: string },
    ip: string,
  ): Promise<{ decision: LearningPracticeDecision; scorePercent: number; credentialId: string | null }> {
    const outcome = await this.db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(learningPracticeSubmissions)
        .where(eq(learningPracticeSubmissions.id, id))
        .for("update")
        .limit(1);
      if (locked === undefined) {
        throw notFound();
      }
      if (locked.status !== "submitted") {
        throw new AppError(409, "already_reviewed", "Bài nộp này đã được chấm.");
      }
      const config = await this.configOf(tx, locked.releaseId);
      const task = taskFor(config, locked.level, locked.industry);
      if (task === null) {
        throw new AppError(409, "task_missing", "Phiên bản nội dung không còn bài thực hành tương ứng.");
      }
      const rows = buildScores(task.criteria, input.scores);
      if (rows === null) {
        throw new AppError(400, "invalid_request", "Cần chấm đủ mọi tiêu chí, điểm nguyên từ 0 đến 4.");
      }
      const scoring = scorePractice(rows);
      if (input.decision === "approved" && !scoring.passes) {
        throw new AppError(
          409,
          "not_passing",
          `Chưa đủ điều kiện duyệt: cần từ ${PRACTICE_PASS_SCORE}/100 và mọi tiêu chí bắt buộc từ ${PRACTICE_REQUIRED_MIN}/4.`,
        );
      }
      const comment = input.comment.trim();
      if (input.decision !== "approved" && comment.length < 10) {
        throw new AppError(400, "invalid_request", "Cần nhận xét cho người học (ít nhất 10 ký tự).");
      }
      await tx.insert(learningPracticeReviews).values({
        submissionId: locked.id,
        reviewerId: admin.adminId,
        reviewerName: admin.name,
        scores: rows,
        scorePercent: scoring.percent,
        requiredMet: scoring.requiredMet,
        decision: input.decision,
        comment,
      });
      await tx
        .update(learningPracticeSubmissions)
        .set({ status: input.decision })
        .where(eq(learningPracticeSubmissions.id, locked.id));
      let credentialId: string | null = null;
      if (input.decision === "approved") {
        credentialId = await this.exams.issueAfterPractice(tx, locked.attemptId);
        if (credentialId === null) {
          const [existing] = await tx
            .select({ credentialId: learningCredentials.credentialId })
            .from(learningCredentials)
            .where(
              and(
                eq(learningCredentials.userId, locked.userId),
                eq(learningCredentials.level, locked.level),
                eq(learningCredentials.industry, locked.industry),
                eq(learningCredentials.status, "issued"),
              ),
            )
            .limit(1);
          credentialId = existing?.credentialId ?? null;
        }
      }
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.practice.reviewed",
          entity: "learning_practice_submission",
          entityId: locked.id,
          meta: { decision: input.decision, scorePercent: scoring.percent, credentialId },
          ip,
        },
        tx,
      );
      const [owner] = await tx
        .select({ email: users.email, guest: users.guest })
        .from(users)
        .where(eq(users.id, locked.userId))
        .limit(1);
      if (owner !== undefined && !owner.guest) {
        const prefix = locked.locale === "vi" ? "" : `/${locked.locale}`;
        const path =
          input.decision === "approved"
            ? "/chung-chi-esg-ca-nhan/chung-nhan"
            : `/chung-chi-esg-ca-nhan/thuc-hanh/${locked.enrollmentId}`;
        await this.mail.enqueue(
          {
            to: owner.email,
            template: "practice_result",
            payload: {
              decision: input.decision,
              taskTitle: locked.taskTitle,
              levelName: `Level ${locked.level} · ${LEVEL_NAMES[locked.level] ?? ""}`,
              score: round1(scoring.percent),
              comment: comment.slice(0, 2000),
              url: `${this.env.PUBLIC_BASE_URL.replace(/\/$/, "")}${prefix}${path}`,
              credentialId,
              locale: locked.locale,
            },
          },
          tx,
        );
      }
      return { decision: input.decision, scorePercent: round1(scoring.percent), credentialId };
    });
    return outcome;
  }

  async removeOrphanFiles(): Promise<number> {
    const orphans = await this.db
      .select({ id: files.id })
      .from(files)
      .where(
        and(
          eq(files.kind, "practice_file"),
          isNotNull(files.referencedAt),
          isNull(files.deletedAt),
          notExists(
            this.db.select({ one: sql`1` }).from(learningPracticeFiles).where(eq(learningPracticeFiles.fileId, files.id)),
          ),
        ),
      );
    if (orphans.length === 0) {
      return 0;
    }
    await this.fileService.markDeleted(
      this.db,
      orphans.map((row) => row.id),
    );
    this.logger.log(`Đã đánh dấu xóa ${orphans.length} tệp bài thực hành không còn bài nộp.`);
    return orphans.length;
  }

  private async ownedEnrollment(executor: Executor, userId: string, enrollmentId: string) {
    const [enrollment] = await executor
      .select()
      .from(learningEnrollments)
      .where(and(eq(learningEnrollments.id, enrollmentId), eq(learningEnrollments.userId, userId)))
      .limit(1);
    if (enrollment === undefined) {
      throw new AppError(404, "not_found", "Không tìm thấy ghi danh.");
    }
    return enrollment;
  }

  private async context(
    executor: Executor,
    userId: string,
    enrollment: typeof learningEnrollments.$inferSelect,
  ): Promise<{
    state: PracticeState;
    task: PracticeTask | null;
    attemptId: string | null;
    releaseId: string;
    credentialId: string | null;
  }> {
    const [release] = await executor
      .select({ id: learningReleases.id, config: learningReleases.config })
      .from(learningReleases)
      .where(eq(learningReleases.status, "published"))
      .limit(1);
    if (release === undefined) {
      throw new AppError(404, "not_released", "Nội dung học chưa được mở.");
    }
    if (enrollment.level < 2) {
      throw new AppError(409, "no_practice", "Cấp này không có bài thực hành.");
    }
    const task = taskFor(release.config, enrollment.level, enrollment.industry);
    const base = { task, releaseId: release.id };
    const [credential] = await executor
      .select({ credentialId: learningCredentials.credentialId })
      .from(learningCredentials)
      .where(
        and(
          eq(learningCredentials.userId, userId),
          eq(learningCredentials.level, enrollment.level),
          eq(learningCredentials.industry, enrollment.industry),
          eq(learningCredentials.status, "issued"),
        ),
      )
      .limit(1);
    const [last] = await executor
      .select({ id: learningAttempts.id, passedTheory: learningAttempts.passedTheory })
      .from(learningAttempts)
      .where(and(eq(learningAttempts.enrollmentId, enrollment.id), eq(learningAttempts.status, "submitted")))
      .orderBy(desc(learningAttempts.submittedAt))
      .limit(1);
    if (credential !== undefined) {
      return { ...base, state: "certified", attemptId: last?.id ?? null, credentialId: credential.credentialId };
    }
    if (last === undefined || last.passedTheory !== true) {
      return { ...base, state: "theory_required", attemptId: null, credentialId: null };
    }
    const [latest] = await executor
      .select({ status: learningPracticeSubmissions.status })
      .from(learningPracticeSubmissions)
      .where(eq(learningPracticeSubmissions.attemptId, last.id))
      .orderBy(desc(learningPracticeSubmissions.round))
      .limit(1);
    if (latest?.status === "approved") {
      return { ...base, state: "theory_required", attemptId: null, credentialId: null };
    }
    if (latest?.status === "submitted") {
      return { ...base, state: "waiting", attemptId: last.id, credentialId: null };
    }
    if (task === null) {
      return { ...base, state: "theory_required", attemptId: last.id, credentialId: null };
    }
    return { ...base, state: "can_submit", attemptId: last.id, credentialId: null };
  }

  private async submissionViews(attemptId: string, includeReview: boolean): Promise<PracticeSubmissionView[]> {
    const rows = await this.db
      .select({ id: learningPracticeSubmissions.id })
      .from(learningPracticeSubmissions)
      .where(eq(learningPracticeSubmissions.attemptId, attemptId))
      .orderBy(desc(learningPracticeSubmissions.round));
    return this.viewsOf(
      rows.map((row) => row.id),
      includeReview,
    );
  }

  private async viewsOf(ids: readonly string[], includeReview: boolean): Promise<PracticeSubmissionView[]> {
    if (ids.length === 0) {
      return [];
    }
    const subs = await this.db
      .select()
      .from(learningPracticeSubmissions)
      .where(inArray(learningPracticeSubmissions.id, [...ids]));
    const fileRows = await this.db
      .select({
        submissionId: learningPracticeFiles.submissionId,
        id: files.id,
        name: files.originalName,
        mime: files.mime,
        size: files.size,
        createdAt: learningPracticeFiles.createdAt,
      })
      .from(learningPracticeFiles)
      .innerJoin(files, eq(files.id, learningPracticeFiles.fileId))
      .where(inArray(learningPracticeFiles.submissionId, [...ids]))
      .orderBy(asc(learningPracticeFiles.createdAt));
    const reviews = includeReview
      ? await this.db
          .select()
          .from(learningPracticeReviews)
          .where(inArray(learningPracticeReviews.submissionId, [...ids]))
      : [];
    const byId = new Map(subs.map((row) => [row.id, row]));
    return ids
      .map((id) => byId.get(id))
      .filter((row): row is SubmissionRow => row !== undefined)
      .map((row) => {
        const review = reviews.find((item) => item.submissionId === row.id);
        return {
          id: row.id,
          round: row.round,
          status: row.status,
          submittedAt: row.submittedAt.toISOString(),
          summary: row.summary,
          links: row.links,
          files: fileRows
            .filter((item) => item.submissionId === row.id)
            .map((item) => ({ id: item.id, name: item.name, mime: item.mime, size: item.size })),
          review:
            review === undefined
              ? null
              : {
                  scorePercent: round1(review.scorePercent),
                  requiredMet: review.requiredMet,
                  decision: review.decision,
                  comment: review.comment,
                  scores: review.scores,
                  reviewedAt: review.createdAt.toISOString(),
                  reviewerName: review.reviewerName,
                },
        };
      });
  }

  private async configOf(executor: Executor, releaseId: string) {
    const [release] = await executor
      .select({ config: learningReleases.config })
      .from(learningReleases)
      .where(eq(learningReleases.id, releaseId))
      .limit(1);
    if (release === undefined) {
      throw new Error("Không tìm thấy phiên bản nội dung");
    }
    return release.config;
  }
}

function notFound(): AppError {
  return new AppError(404, "not_found", "Không tìm thấy bài nộp.");
}

function practiceBlockedMessage(state: PracticeState): string {
  switch (state) {
    case "certified":
      return "Bạn đã có chứng nhận cho cấp này.";
    case "theory_required":
      return "Bạn cần đạt bài thi lý thuyết của cấp này trước khi nộp bài thực hành.";
    case "waiting":
      return "Bài thực hành của bạn đang chờ chấm.";
    case "can_submit":
      return "Chưa có bài thực hành cho cấp này.";
  }
}

