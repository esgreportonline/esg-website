import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";

import { AuditService } from "../audit/audit.service.js";
import type { AuthUser } from "../auth/auth.types.js";
import { AppError } from "../common/app-error.js";
import { APP_ENV } from "../config/config.constants.js";
import type { AppEnv } from "../config/env.schema.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  LEARNING_DOMAINS,
  learningAssets,
  learningAttempts,
  learningCredentialCounters,
  learningCredentials,
  learningEnrollments,
  learningPracticeSubmissions,
  learningQuestions,
  learningReleases,
  type AttemptResult,
  type DomainTally,
  type ExamItem,
  type LearningConfig,
  type LearningDomain,
  type LearningFormat,
  type LearningIndustry,
} from "../database/schema/index.js";
import {
  ATTEMPT_DEADLINE_GRACE_SECONDS,
  EMPTY_ATTEMPT_RETENTION_DAYS,
  LEVEL_NAMES,
} from "./learning.constants.js";
import {
  buildExam,
  displayToOriginal,
  formatCredentialId,
  gradeAttempt,
  originalToDisplay,
  requiresPractice,
  type ExamQuestion,
} from "./exam.js";
import { LearningService } from "./learning.service.js";

type Executor = Pick<Database, "select" | "insert" | "update" | "execute">;
type AttemptRow = typeof learningAttempts.$inferSelect;

export interface ExamQuestionView {
  code: string;
  prompt: string;
  format: LearningFormat;
  multi: boolean;
  options: string[];
  asset: { code: string; kind: "image" | "video"; fileUrl: string } | null;
}

export interface DomainScoreView {
  domain: LearningDomain;
  score: number | null;
  earned: number;
  max: number;
}

export interface ResultView {
  scoreTotal: number;
  scoreEsg: number;
  scorePlatform: number;
  passedTheory: boolean;
  grade: string;
  correct: number;
  total: number;
  domains: DomainScoreView[];
  reviewTopics: string[];
  credentialId: string | null;
  pendingPractice: boolean;
  submittedAt: string;
}

export interface AttemptView {
  id: string;
  level: number;
  industry: LearningIndustry;
  status: "in_progress" | "submitted";
  startedAt: string;
  deadlineAt: string;
  serverNow: string;
  questions: ExamQuestionView[];
  answers: Record<string, number[]>;
  result: ResultView | null;
}

export type ExamState = "not_open" | "certified" | "in_progress" | "cooldown" | "pending_practice" | "ready";

export interface ExamOverview {
  enrollmentId: string;
  state: ExamState;
  attemptId: string | null;
  retryAt: string | null;
  credentialId: string | null;
  last: { attemptId: string; submittedAt: string; scoreTotal: number; passedTheory: boolean } | null;
}

export interface CredentialView {
  credentialId: string;
  level: number;
  levelName: string;
  industry: LearningIndustry;
  recipientName: string;
  grade: string;
  scoreTotal: number;
  scoreEsg: number;
  scorePlatform: number;
  domains: DomainScoreView[];
  issuedAt: string;
  status: "issued" | "revoked";
  revokedAt: string | null;
}

export interface PublicCredentialView {
  credentialId: string;
  recipientName: string;
  level: number;
  levelName: string;
  industry: LearningIndustry;
  issuedAt: string;
  status: "issued" | "revoked";
  revokedAt: string | null;
  issuer: string;
}

export interface AdminCredentialRow extends CredentialView {
  id: string;
  email: string | null;
  revokedReason: string | null;
  revokedBy: string | null;
  releaseVersion: string;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function domainViews(domains: Partial<Record<LearningDomain, DomainTally>>): DomainScoreView[] {
  return LEARNING_DOMAINS.map((domain) => {
    const tally = domains[domain];
    return {
      domain,
      score: tally === undefined || tally.max === 0 ? null : round1((tally.earned / tally.max) * 100),
      earned: tally?.earned ?? 0,
      max: tally?.max ?? 0,
    };
  });
}

@Injectable()
export class ExamService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(LearningService) private readonly learning: LearningService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  async overview(user: AuthUser): Promise<{ items: ExamOverview[] }> {
    const release = await this.published();
    const enrollments = await this.db
      .select()
      .from(learningEnrollments)
      .where(eq(learningEnrollments.userId, user.userId));
    const items: ExamOverview[] = [];
    for (const enrollment of enrollments) {
      const [credential] = await this.db
        .select({ credentialId: learningCredentials.credentialId })
        .from(learningCredentials)
        .where(
          and(
            eq(learningCredentials.userId, user.userId),
            eq(learningCredentials.level, enrollment.level),
            eq(learningCredentials.industry, enrollment.industry),
            eq(learningCredentials.status, "issued"),
          ),
        )
        .limit(1);
      const [open] = await this.db
        .select()
        .from(learningAttempts)
        .where(and(eq(learningAttempts.enrollmentId, enrollment.id), eq(learningAttempts.status, "in_progress")))
        .limit(1);
      let openAttempt = open;
      if (openAttempt !== undefined && this.isExpired(openAttempt)) {
        await this.finalize(openAttempt.id);
        openAttempt = undefined;
      }
      const [last] = await this.db
        .select()
        .from(learningAttempts)
        .where(and(eq(learningAttempts.enrollmentId, enrollment.id), eq(learningAttempts.status, "submitted")))
        .orderBy(desc(learningAttempts.submittedAt))
        .limit(1);
      const lastView =
        last === undefined || last.submittedAt === null
          ? null
          : {
              attemptId: last.id,
              submittedAt: last.submittedAt.toISOString(),
              scoreTotal: round1(last.scoreTotal ?? 0),
              passedTheory: last.passedTheory === true,
            };
      let retryAt: Date | null = null;
      if (release !== null && last !== undefined && last.passedTheory !== true && last.submittedAt !== null) {
        const until = new Date(last.submittedAt.getTime() + release.config.retryCooldownHours * 3_600_000);
        retryAt = until.getTime() > Date.now() ? until : null;
      }
      let state: ExamState;
      if (release === null || !release.config.openLevels.includes(enrollment.level)) {
        state = "not_open";
      } else if (credential !== undefined) {
        state = "certified";
      } else if (openAttempt !== undefined) {
        state = "in_progress";
      } else if (retryAt !== null) {
        state = "cooldown";
      } else if (
        last?.passedTheory === true &&
        requiresPractice(enrollment.level) &&
        !(await this.practiceApproved(last.id))
      ) {
        state = "pending_practice";
      } else {
        state = "ready";
      }
      items.push({
        enrollmentId: enrollment.id,
        state,
        attemptId: openAttempt?.id ?? null,
        retryAt: retryAt?.toISOString() ?? null,
        credentialId: credential?.credentialId ?? null,
        last: lastView,
      });
    }
    return { items };
  }

  async start(user: AuthUser, input: { enrollmentId: string; displayName: string }): Promise<AttemptView> {
    const release = await this.published();
    if (release === null) {
      throw new AppError(404, "not_released", "Nội dung học chưa được mở.");
    }
    const [enrollment] = await this.db
      .select()
      .from(learningEnrollments)
      .where(and(eq(learningEnrollments.id, input.enrollmentId), eq(learningEnrollments.userId, user.userId)))
      .limit(1);
    if (enrollment === undefined) {
      throw new AppError(404, "not_found", "Không tìm thấy ghi danh.");
    }
    if (!release.config.openLevels.includes(enrollment.level)) {
      throw new AppError(409, "level_not_open", "Cấp này chưa mở thi. Đang chờ đánh giá thực hành.");
    }
    const [existing] = await this.db
      .select()
      .from(learningAttempts)
      .where(and(eq(learningAttempts.enrollmentId, enrollment.id), eq(learningAttempts.status, "in_progress")))
      .limit(1);
    if (existing !== undefined) {
      if (!this.isExpired(existing)) {
        return this.view(existing);
      }
      await this.finalize(existing.id);
    }
    const [credential] = await this.db
      .select({ id: learningCredentials.id })
      .from(learningCredentials)
      .where(
        and(
          eq(learningCredentials.userId, user.userId),
          eq(learningCredentials.level, enrollment.level),
          eq(learningCredentials.industry, enrollment.industry),
          eq(learningCredentials.status, "issued"),
        ),
      )
      .limit(1);
    if (credential !== undefined) {
      throw new AppError(409, "already_certified", "Bạn đã có chứng nhận cho cấp này.");
    }
    const course = await this.learning.courseOf(user.userId, enrollment.id);
    if (course === null || !course.studyDone) {
      throw new AppError(409, "study_incomplete", "Bạn cần hoàn thành các học liệu bắt buộc trước khi thi.");
    }
    const [last] = await this.db
      .select()
      .from(learningAttempts)
      .where(and(eq(learningAttempts.enrollmentId, enrollment.id), eq(learningAttempts.status, "submitted")))
      .orderBy(desc(learningAttempts.submittedAt))
      .limit(1);
    if (last !== undefined && last.passedTheory !== true && last.submittedAt !== null) {
      const until = new Date(last.submittedAt.getTime() + release.config.retryCooldownHours * 3_600_000);
      if (until.getTime() > Date.now()) {
        throw new AppError(409, "cooldown", "Chưa đến thời điểm được thi lại.", { retryAt: until.toISOString() });
      }
    }
    if (
      last !== undefined &&
      last.passedTheory === true &&
      requiresPractice(enrollment.level) &&
      !(await this.practiceApproved(last.id))
    ) {
      throw new AppError(409, "pending_practice", "Bạn đã đạt lý thuyết và đang chờ đánh giá thực hành.");
    }
    const matrix = release.config.matrix[String(enrollment.level)];
    if (matrix === undefined) {
      throw new AppError(409, "level_not_open", "Cấp này chưa có ma trận đề thi.");
    }
    const pool = await this.pool(release.id, enrollment.level);
    const history = await this.db
      .select({ exam: learningAttempts.exam })
      .from(learningAttempts)
      .where(and(eq(learningAttempts.enrollmentId, enrollment.id), eq(learningAttempts.status, "submitted")))
      .orderBy(learningAttempts.startedAt);
    const seenCodes = history.flatMap((row) => row.exam.map((item) => item.code));
    const exam = buildExam({
      level: enrollment.level,
      industry: enrollment.industry,
      matrix,
      pool,
      seenCodes,
      rng: Math.random,
    });
    if (exam === null) {
      throw new AppError(409, "not_enough_questions", "Chưa đủ câu hỏi đã duyệt để tạo đề thi.");
    }
    const now = new Date();
    const deadline = new Date(now.getTime() + matrix.minutes * 60_000);
    let created: AttemptRow | undefined;
    try {
      created = await this.db.transaction(async (tx) => {
        await tx
          .update(learningEnrollments)
          .set({ displayName: input.displayName, nameConfirmedAt: sql`now()` })
          .where(eq(learningEnrollments.id, enrollment.id));
        const [row] = await tx
          .insert(learningAttempts)
          .values({
            userId: user.userId,
            enrollmentId: enrollment.id,
            releaseId: release.id,
            level: enrollment.level,
            industry: enrollment.industry,
            startedAt: now,
            deadlineAt: deadline,
            exam,
          })
          .returning();
        return row;
      });
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }
      const [again] = await this.db
        .select()
        .from(learningAttempts)
        .where(and(eq(learningAttempts.enrollmentId, enrollment.id), eq(learningAttempts.status, "in_progress")))
        .limit(1);
      created = again;
    }
    if (created === undefined) {
      throw new Error("Không tạo được lượt thi");
    }
    return this.view(created);
  }

  async get(user: AuthUser, id: string): Promise<AttemptView> {
    let attempt = await this.owned(user, id);
    if (attempt.status === "in_progress" && this.isExpired(attempt)) {
      attempt = await this.finalize(attempt.id);
    }
    return this.view(attempt);
  }

  async save(
    user: AuthUser,
    id: string,
    answers: readonly { code: string; selected: number[] }[],
  ): Promise<{ saved: number; serverNow: string }> {
    const attempt = await this.owned(user, id);
    if (attempt.status !== "in_progress") {
      throw new AppError(409, "attempt_closed", "Bài thi đã được nộp.");
    }
    if (this.isExpired(attempt)) {
      await this.finalize(attempt.id);
      throw new AppError(409, "attempt_expired", "Đã hết giờ làm bài. Bài thi đã được nộp tự động.");
    }
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(learningAttempts)
        .where(eq(learningAttempts.id, id))
        .for("update")
        .limit(1);
      if (row === undefined || row.status !== "in_progress") {
        throw new AppError(409, "attempt_closed", "Bài thi đã được nộp.");
      }
      const next = this.merge(row, answers);
      await tx.update(learningAttempts).set({ answers: next }).where(eq(learningAttempts.id, id));
    });
    return { saved: answers.length, serverNow: new Date().toISOString() };
  }

  async submit(
    user: AuthUser,
    id: string,
    answers: readonly { code: string; selected: number[] }[] | undefined,
  ): Promise<AttemptView> {
    const attempt = await this.owned(user, id);
    if (attempt.status === "in_progress" && answers !== undefined && !this.isExpired(attempt)) {
      await this.db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(learningAttempts)
          .where(eq(learningAttempts.id, id))
          .for("update")
          .limit(1);
        if (row !== undefined && row.status === "in_progress") {
          await tx
            .update(learningAttempts)
            .set({ answers: this.merge(row, answers) })
            .where(eq(learningAttempts.id, id));
        }
      });
    }
    const done = attempt.status === "submitted" ? attempt : await this.finalize(id);
    return this.view(done);
  }

  async submitExpired(limit = 50): Promise<number> {
    const cutoff = new Date(Date.now() - ATTEMPT_DEADLINE_GRACE_SECONDS * 1000);
    const rows = await this.db
      .select({ id: learningAttempts.id })
      .from(learningAttempts)
      .where(and(eq(learningAttempts.status, "in_progress"), lt(learningAttempts.deadlineAt, cutoff)))
      .limit(limit);
    for (const row of rows) {
      await this.finalize(row.id);
    }
    return rows.length;
  }

  async removeEmptyAttempts(): Promise<number> {
    const result = await this.db.execute(sql`
      delete from learning_attempts
      where status = 'submitted'
        and answers = '{}'::jsonb
        and submitted_at < now() - make_interval(days => ${EMPTY_ATTEMPT_RETENTION_DAYS})
        and not exists (
          select 1 from learning_credentials c where c.attempt_id = learning_attempts.id
        )
    `);
    return result.rowCount ?? 0;
  }

  async myCredentials(user: AuthUser): Promise<{ credentials: CredentialView[] }> {
    const rows = await this.db
      .select()
      .from(learningCredentials)
      .where(eq(learningCredentials.userId, user.userId))
      .orderBy(desc(learningCredentials.issuedAt));
    return { credentials: rows.map((row) => this.credentialView(row)) };
  }

  async myCredential(user: AuthUser, credentialId: string): Promise<CredentialView> {
    const [row] = await this.db
      .select()
      .from(learningCredentials)
      .where(and(eq(learningCredentials.credentialId, credentialId), eq(learningCredentials.userId, user.userId)))
      .limit(1);
    if (row === undefined) {
      throw new AppError(404, "not_found", "Không tìm thấy chứng nhận.");
    }
    return this.credentialView(row);
  }

  async verify(credentialId: string): Promise<PublicCredentialView> {
    const [row] = await this.db
      .select()
      .from(learningCredentials)
      .where(eq(learningCredentials.credentialId, credentialId))
      .limit(1);
    if (row === undefined) {
      throw new AppError(404, "not_found", "Không tìm thấy chứng nhận với mã này.");
    }
    return {
      credentialId: row.credentialId,
      recipientName: row.recipientName,
      level: row.level,
      levelName: LEVEL_NAMES[row.level] ?? "",
      industry: row.industry,
      issuedAt: row.issuedAt.toISOString(),
      status: row.status,
      revokedAt: row.revokedAt?.toISOString() ?? null,
      issuer: "ESG Report Online",
    };
  }

  async listCredentials(filter: { q?: string | undefined; status?: "issued" | "revoked" | undefined }): Promise<{
    credentials: AdminCredentialRow[];
  }> {
    const conditions = [];
    if (filter.status !== undefined) {
      conditions.push(eq(learningCredentials.status, filter.status));
    }
    if (filter.q !== undefined && filter.q !== "") {
      const pattern = `%${filter.q.replace(/[\\%_]/gu, (match) => `\\${match}`)}%`;
      conditions.push(
        sql`(${learningCredentials.credentialId} ilike ${pattern} or ${learningCredentials.recipientName} ilike ${pattern})`,
      );
    }
    const rows = await this.db
      .select({ credential: learningCredentials, email: sql<string | null>`(select email from users where users.id = ${learningCredentials.userId})` })
      .from(learningCredentials)
      .where(conditions.length === 0 ? undefined : and(...conditions))
      .orderBy(desc(learningCredentials.issuedAt))
      .limit(200);
    return {
      credentials: rows.map(({ credential, email }) => ({
        ...this.credentialView(credential),
        id: credential.id,
        email,
        revokedReason: credential.revokedReason,
        revokedBy: credential.revokedBy,
        releaseVersion: credential.releaseVersion,
      })),
    };
  }

  async revoke(id: string, reason: string, admin: { adminId: string; email: string }, ip: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(learningCredentials)
        .set({ status: "revoked", revokedAt: sql`now()`, revokedBy: admin.email, revokedReason: reason })
        .where(and(eq(learningCredentials.id, id), eq(learningCredentials.status, "issued")))
        .returning({ credentialId: learningCredentials.credentialId });
      if (row === undefined) {
        throw new AppError(404, "not_found", "Không tìm thấy chứng nhận đang hiệu lực.");
      }
      await this.audit.record(
        {
          actorType: "admin",
          actorId: admin.adminId,
          action: "learning.credential.revoked",
          entity: "learning_credential",
          entityId: id,
          meta: { credentialId: row.credentialId, reason },
          ip,
        },
        tx,
      );
    });
  }

  private merge(row: AttemptRow, answers: readonly { code: string; selected: number[] }[]): Record<string, number[]> {
    const next = { ...row.answers };
    for (const answer of answers) {
      const item = row.exam.find((candidate) => candidate.code === answer.code);
      if (item === undefined) {
        throw new AppError(400, "invalid_request", "Câu trả lời không thuộc đề thi này.");
      }
      const original = displayToOriginal(item, answer.selected);
      if (original.length === 0) {
        delete next[answer.code];
      } else {
        next[answer.code] = original;
      }
    }
    return next;
  }

  private isExpired(attempt: AttemptRow): boolean {
    return attempt.deadlineAt.getTime() + ATTEMPT_DEADLINE_GRACE_SECONDS * 1000 < Date.now();
  }

  private async finalize(id: string): Promise<AttemptRow> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(learningAttempts)
        .where(eq(learningAttempts.id, id))
        .for("update")
        .limit(1);
      if (row === undefined) {
        throw new AppError(404, "not_found", "Không tìm thấy lượt thi.");
      }
      if (row.status === "submitted") {
        return row;
      }
      const config = await this.configOf(row.releaseId, tx);
      const questions = await this.examQuestions(
        tx,
        row.releaseId,
        row.exam.map((item) => item.code),
      );
      const result = gradeAttempt(row.exam, questions, row.answers, config);
      const [updated] = await tx
        .update(learningAttempts)
        .set({
          status: "submitted",
          submittedAt: sql`now()`,
          result,
          scoreTotal: result.scoreTotal,
          passedTheory: result.passedTheory,
        })
        .where(eq(learningAttempts.id, id))
        .returning();
      if (updated === undefined) {
        throw new Error("Không ghi được kết quả");
      }
      if (result.passedTheory && !requiresPractice(updated.level)) {
        await this.issue(tx, updated, result);
      }
      return updated;
    });
  }

  async issueAfterPractice(tx: Executor, attemptId: string): Promise<string | null> {
    const [attempt] = await tx.select().from(learningAttempts).where(eq(learningAttempts.id, attemptId)).limit(1);
    if (attempt === undefined || attempt.result === null || attempt.passedTheory !== true) {
      throw new AppError(409, "not_eligible", "Lượt thi này chưa đạt lý thuyết.");
    }
    return this.issue(tx, attempt, attempt.result);
  }

  private async issue(tx: Executor, attempt: AttemptRow, result: AttemptResult): Promise<string | null> {
    const [existing] = await tx
      .select({ id: learningCredentials.id })
      .from(learningCredentials)
      .where(
        and(
          eq(learningCredentials.userId, attempt.userId),
          eq(learningCredentials.level, attempt.level),
          eq(learningCredentials.industry, attempt.industry),
          eq(learningCredentials.status, "issued"),
        ),
      )
      .limit(1);
    if (existing !== undefined) {
      return null;
    }
    const [enrollment] = await tx
      .select({ displayName: learningEnrollments.displayName })
      .from(learningEnrollments)
      .where(eq(learningEnrollments.id, attempt.enrollmentId))
      .limit(1);
    const [release] = await tx
      .select({ version: learningReleases.version })
      .from(learningReleases)
      .where(eq(learningReleases.id, attempt.releaseId))
      .limit(1);
    if (enrollment === undefined || release === undefined) {
      throw new Error("Thiếu dữ liệu để cấp chứng nhận");
    }
    const year = new Date().getUTCFullYear();
    const [counter] = await tx
      .insert(learningCredentialCounters)
      .values({ level: attempt.level, year, lastNumber: 1 })
      .onConflictDoUpdate({
        target: [learningCredentialCounters.level, learningCredentialCounters.year],
        set: { lastNumber: sql`${learningCredentialCounters.lastNumber} + 1` },
      })
      .returning({ lastNumber: learningCredentialCounters.lastNumber });
    if (counter === undefined) {
      throw new Error("Không cấp được số chứng nhận");
    }
    const credentialId = formatCredentialId(attempt.level, year, counter.lastNumber);
    await tx.insert(learningCredentials).values({
      credentialId,
      userId: attempt.userId,
      attemptId: attempt.id,
      level: attempt.level,
      industry: attempt.industry,
      recipientName: enrollment.displayName,
      grade: result.grade,
      scoreTotal: result.scoreTotal,
      scoreEsg: result.scoreEsg,
      scorePlatform: result.scorePlatform,
      domains: result.domains,
      releaseVersion: release.version,
    });
    await this.audit.record(
      {
        actorType: "user",
        actorId: attempt.userId,
        action: "learning.credential.issued",
        entity: "learning_credential",
        entityId: attempt.id,
        meta: { credentialId, level: attempt.level },
      },
      tx,
    );
    return credentialId;
  }

  private async view(attempt: AttemptRow): Promise<AttemptView> {
    const base = {
      id: attempt.id,
      level: attempt.level,
      industry: attempt.industry,
      status: attempt.status,
      startedAt: attempt.startedAt.toISOString(),
      deadlineAt: attempt.deadlineAt.toISOString(),
      serverNow: new Date().toISOString(),
    };
    if (attempt.status === "submitted" && attempt.result !== null) {
      return {
        ...base,
        questions: [],
        answers: {},
        result: await this.resultView(attempt, attempt.result),
      };
    }
    const rows = await this.db
      .select()
      .from(learningQuestions)
      .where(
        and(
          eq(learningQuestions.releaseId, attempt.releaseId),
          inArray(
            learningQuestions.code,
            attempt.exam.map((item) => item.code),
          ),
        ),
      );
    const assetCodes = rows.flatMap((row) => (row.format === "text" || row.assetCode === null ? [] : [row.assetCode]));
    const assetRows =
      assetCodes.length === 0
        ? []
        : await this.db
            .select({ code: learningAssets.code, kind: learningAssets.kind })
            .from(learningAssets)
            .where(and(eq(learningAssets.releaseId, attempt.releaseId), inArray(learningAssets.code, assetCodes)));
    const byCode = new Map(rows.map((row) => [row.code, row] as const));
    const questions: ExamQuestionView[] = attempt.exam.flatMap((item) => {
      const row = byCode.get(item.code);
      if (row === undefined) {
        return [];
      }
      const asset = assetRows.find((candidate) => candidate.code === row.assetCode);
      return [
        {
          code: row.code,
          prompt: row.prompt,
          format: row.format,
          multi: row.answerKey.length > 1,
          options: item.order.map((index) => row.options[index] ?? ""),
          asset:
            row.format === "text" || asset === undefined
              ? null
              : {
                  code: asset.code,
                  kind: asset.kind,
                  fileUrl: `/api/v1/learning/assets/${encodeURIComponent(asset.code)}/file`,
                },
        },
      ];
    });
    const answers: Record<string, number[]> = {};
    for (const item of attempt.exam) {
      const saved = attempt.answers[item.code];
      if (saved !== undefined) {
        answers[item.code] = originalToDisplay(item, saved);
      }
    }
    return { ...base, questions, answers, result: null };
  }

  private async resultView(attempt: AttemptRow, result: AttemptResult): Promise<ResultView> {
    const missed = result.items.filter((item) => item.earned < item.max).map((item) => item.code);
    const topicRows =
      missed.length === 0
        ? []
        : await this.db
            .select({ topic: learningQuestions.topic })
            .from(learningQuestions)
            .where(and(eq(learningQuestions.releaseId, attempt.releaseId), inArray(learningQuestions.code, missed)));
    const [credential] = await this.db
      .select({ credentialId: learningCredentials.credentialId })
      .from(learningCredentials)
      .where(eq(learningCredentials.attemptId, attempt.id))
      .limit(1);
    return {
      scoreTotal: round1(result.scoreTotal),
      scoreEsg: round1(result.scoreEsg),
      scorePlatform: round1(result.scorePlatform),
      passedTheory: result.passedTheory,
      grade: result.grade,
      correct: result.items.filter((item) => item.earned >= item.max).length,
      total: result.items.length,
      domains: domainViews(result.domains),
      reviewTopics: [...new Set(topicRows.map((row) => row.topic.trim()).filter((topic) => topic !== ""))].sort(),
      credentialId: credential?.credentialId ?? null,
      pendingPractice: result.passedTheory && requiresPractice(attempt.level),
      submittedAt: (attempt.submittedAt ?? new Date()).toISOString(),
    };
  }

  private credentialView(row: typeof learningCredentials.$inferSelect): CredentialView {
    return {
      credentialId: row.credentialId,
      level: row.level,
      levelName: LEVEL_NAMES[row.level] ?? "",
      industry: row.industry,
      recipientName: row.recipientName,
      grade: row.grade,
      scoreTotal: round1(row.scoreTotal),
      scoreEsg: round1(row.scoreEsg),
      scorePlatform: round1(row.scorePlatform),
      domains: domainViews(row.domains),
      issuedAt: row.issuedAt.toISOString(),
      status: row.status,
      revokedAt: row.revokedAt?.toISOString() ?? null,
    };
  }

  private async owned(user: AuthUser, id: string): Promise<AttemptRow> {
    const [row] = await this.db
      .select()
      .from(learningAttempts)
      .where(and(eq(learningAttempts.id, id), eq(learningAttempts.userId, user.userId)))
      .limit(1);
    if (row === undefined) {
      throw new AppError(404, "not_found", "Không tìm thấy lượt thi.");
    }
    return row;
  }

  private async practiceApproved(attemptId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: learningPracticeSubmissions.id })
      .from(learningPracticeSubmissions)
      .where(and(eq(learningPracticeSubmissions.attemptId, attemptId), eq(learningPracticeSubmissions.status, "approved")))
      .limit(1);
    return row !== undefined;
  }

  private async published(): Promise<{ id: string; config: LearningConfig } | null> {
    const [release] = await this.db
      .select({ id: learningReleases.id, config: learningReleases.config })
      .from(learningReleases)
      .where(eq(learningReleases.status, "published"))
      .limit(1);
    return release ?? null;
  }

  private async configOf(releaseId: string, executor: Executor = this.db): Promise<LearningConfig> {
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

  private async pool(releaseId: string, level: number): Promise<ExamQuestion[]> {
    const rows = await this.db
      .select()
      .from(learningQuestions)
      .where(and(eq(learningQuestions.releaseId, releaseId), eq(learningQuestions.level, level)));
    return rows
      .filter((row) => row.approval === "approved" || this.env.LEARNING_ALLOW_PENDING_CONTENT)
      .map(toExamQuestion);
  }

  private async examQuestions(
    executor: Executor,
    releaseId: string,
    codes: readonly string[],
  ): Promise<Map<string, ExamQuestion>> {
    if (codes.length === 0) {
      return new Map();
    }
    const rows = await executor
      .select()
      .from(learningQuestions)
      .where(and(eq(learningQuestions.releaseId, releaseId), inArray(learningQuestions.code, [...codes])));
    return new Map(rows.map((row) => [row.code, toExamQuestion(row)] as const));
  }
}

function toExamQuestion(row: typeof learningQuestions.$inferSelect): ExamQuestion {
  return {
    code: row.code,
    cluster: row.cluster,
    industry: row.industry,
    domain: row.domain,
    points: row.points,
    optionCount: row.options.length,
    answerKey: row.answerKey,
  };
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && typeof current === "object" && current !== null; depth += 1) {
    if ((current as { code?: unknown }).code === "23505") {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export type { ExamItem };
