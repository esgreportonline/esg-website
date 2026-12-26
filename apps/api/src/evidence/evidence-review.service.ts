import type { Readable } from "node:stream";

import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";

import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  evidenceFiles,
  evidenceReviews,
  questions,
  reports,
  type EvidenceReviewReason,
  type EvidenceReviewStatus,
} from "../database/schema/index.js";
import { FilesService } from "../files/files.service.js";
import {
  SettingsService,
  type EvidenceAiSettings,
} from "../settings/settings.service.js";
import {
  UsageBudgetService,
  type UsageBudgetRule,
} from "../usage-budget/usage-budget.service.js";
import { ConcurrencyLimiter } from "./concurrency-limiter.js";
import {
  EVIDENCE_REVIEW_BUDGET_WINDOW_SECONDS,
  EVIDENCE_REVIEW_CONCURRENCY,
  EVIDENCE_REVIEW_MAX_ATTEMPTS,
  EVIDENCE_REVIEW_PROMPT_VERSION,
  EVIDENCE_REVIEW_RETRY_DELAY_MS,
  EVIDENCE_REVIEW_STALE_MINUTES,
} from "./evidence.constants.js";
import {
  decideEvidence,
  EVIDENCE_REVIEWER,
  EvidenceReviewerError,
  type EvidenceReviewer,
  type EvidenceVerdict,
} from "./evidence-reviewer.js";

export interface InitialReview {
  status: Extract<EvidenceReviewStatus, "pending" | "unchecked">;
  reason: Extract<EvidenceReviewReason, "ai_unavailable" | "awaiting_report"> | null;
}

export interface ReportReviewStart {
  queued: number;
  reserved: boolean;
}

interface Outcome {
  status: Exclude<EvidenceReviewStatus, "pending">;
  reason: EvidenceReviewReason | null;
  confidence: number | null;
  note: string | null;
  model: string | null;
}

async function readAll(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string));
  }
  return Buffer.concat(chunks);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

@Injectable()
export class EvidenceReviewService {
  private readonly logger = new Logger("EvidenceReview");
  private readonly limiter = new ConcurrencyLimiter(
    EVIDENCE_REVIEW_CONCURRENCY,
  );

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(UsageBudgetService) private readonly budgets: UsageBudgetService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Optional()
    @Inject(EVIDENCE_REVIEWER)
    private readonly reviewer: EvidenceReviewer | null,
  ) {}

  async isAvailable(): Promise<boolean> {
    return this.reviewer !== null && (await this.settings.evidenceAi()).enabled;
  }

  async initialReview(): Promise<InitialReview> {
    return (await this.isAvailable())
      ? { status: "pending", reason: null }
      : { status: "unchecked", reason: "ai_unavailable" };
  }

  async uploadReview(): Promise<InitialReview> {
    return (await this.isAvailable())
      ? { status: "unchecked", reason: "awaiting_report" }
      : { status: "unchecked", reason: "ai_unavailable" };
  }

  async queueReport(
    userId: string,
    reportId: string,
  ): Promise<ReportReviewStart> {
    if (!(await this.isAvailable())) {
      return { queued: 0, reserved: false };
    }
    const waiting = await this.db
      .select({ id: evidenceReviews.id })
      .from(evidenceReviews)
      .innerJoin(
        evidenceFiles,
        eq(evidenceFiles.id, evidenceReviews.evidenceFileId),
      )
      .where(
        and(
          eq(evidenceFiles.reportId, reportId),
          eq(evidenceReviews.status, "unchecked"),
          isNull(evidenceReviews.overrideStatus),
          lt(evidenceReviews.attempts, EVIDENCE_REVIEW_MAX_ATTEMPTS),
        ),
      );
    if (waiting.length === 0) {
      return { queued: 0, reserved: true };
    }
    const claimed = await this.db
      .update(evidenceReviews)
      .set({
        status: "pending",
        reason: null,
        confidence: null,
        note: null,
        reviewedAt: null,
      })
      .where(
        and(
          inArray(
            evidenceReviews.id,
            waiting.map((row) => row.id),
          ),
          eq(evidenceReviews.status, "unchecked"),
        ),
      )
      .returning({ id: evidenceReviews.id });
    if (claimed.length === 0) {
      return { queued: 0, reserved: true };
    }
    const ai = await this.settings.evidenceAi();
    const reserved = await this.budgets.reserve(
      this.reserveRules(ai, userId),
      claimed.length,
    );
    const ids = claimed.map((row) => row.id);
    if (!reserved) {
      await this.db
        .update(evidenceReviews)
        .set({ status: "unchecked", reason: "ai_quota", reviewedAt: new Date() })
        .where(
          and(
            inArray(evidenceReviews.id, ids),
            eq(evidenceReviews.status, "pending"),
          ),
        );
      return { queued: 0, reserved: false };
    }
    for (const id of ids) {
      this.schedule(id, userId, true);
    }
    return { queued: ids.length, reserved: true };
  }

  reserveRules(ai: EvidenceAiSettings, userId: string): UsageBudgetRule[] {
    return [
      {
        scope: "evidence_review",
        limit: ai.dailyLimit,
        windowSeconds: EVIDENCE_REVIEW_BUDGET_WINDOW_SECONDS,
      },
      {
        scope: "evidence_review_user",
        subject: userId,
        limit: ai.userDailyLimit,
        windowSeconds: EVIDENCE_REVIEW_BUDGET_WINDOW_SECONDS,
      },
    ];
  }

  schedule(reviewId: string, userId: string, reserved = false): void {
    void this.limiter
      .run(() => this.process(reviewId, userId, reserved))
      .catch((error: unknown) => {
        this.logger.error(
          `Kiểm tra minh chứng ${reviewId} lỗi: ${error instanceof Error ? error.message : "không rõ"}`,
        );
      });
  }

  async expireStale(reportId: string): Promise<void> {
    const cutoff = new Date(
      Date.now() - EVIDENCE_REVIEW_STALE_MINUTES * 60_000,
    );
    await this.db
      .update(evidenceReviews)
      .set({ status: "unchecked", reason: "ai_error", reviewedAt: new Date() })
      .where(
        and(
          eq(evidenceReviews.status, "pending"),
          lt(evidenceReviews.updatedAt, cutoff),
          inArray(
            evidenceReviews.evidenceFileId,
            this.db
              .select({ id: evidenceFiles.id })
              .from(evidenceFiles)
              .where(eq(evidenceFiles.reportId, reportId)),
          ),
        ),
      );
  }

  async process(
    reviewId: string,
    userId: string,
    reserved = false,
  ): Promise<void> {
    const outcome = await this.run(reviewId, userId, reserved);
    if (reserved && outcome === "refund") {
      const ai = await this.settings.evidenceAi();
      await this.budgets.release(this.reserveRules(ai, userId), 1);
    }
  }

  private async run(
    reviewId: string,
    userId: string,
    reserved: boolean,
  ): Promise<"done" | "refund"> {
    const [row] = await this.db
      .select({
        status: evidenceReviews.status,
        fileId: evidenceFiles.fileId,
        questionCode: evidenceFiles.questionCode,
        bankId: reports.bankVersionId,
      })
      .from(evidenceReviews)
      .innerJoin(
        evidenceFiles,
        eq(evidenceFiles.id, evidenceReviews.evidenceFileId),
      )
      .innerJoin(reports, eq(reports.id, evidenceFiles.reportId))
      .where(eq(evidenceReviews.id, reviewId))
      .limit(1);
    if (row === undefined || row.status !== "pending") {
      return "refund";
    }
    const reviewer = this.reviewer;
    const ai = await this.settings.evidenceAi();
    if (!ai.enabled || reviewer === null) {
      await this.finish(reviewId, {
        ...EMPTY_OUTCOME,
        status: "unchecked",
        reason: "ai_unavailable",
      });
      return "refund";
    }
    if (!reserved && !(await this.withinBudget(userId, ai))) {
      await this.finish(reviewId, {
        ...EMPTY_OUTCOME,
        status: "unchecked",
        reason: "ai_quota",
        model: reviewer.model,
      });
      return "refund";
    }
    const [question] = await this.db
      .select({ text: questions.text, hint: questions.evidenceHint })
      .from(questions)
      .where(
        and(
          eq(questions.bankId, row.bankId),
          eq(questions.code, row.questionCode),
        ),
      )
      .limit(1);
    const opened = await this.files.open(row.fileId);
    if (question === undefined || opened === null) {
      await this.finish(reviewId, {
        ...EMPTY_OUTCOME,
        status: "unchecked",
        reason: "ai_error",
        model: reviewer.model,
      });
      return "refund";
    }
    let data: Buffer;
    try {
      data = await readAll(opened.stream);
    } catch {
      await this.finish(reviewId, {
        ...EMPTY_OUTCOME,
        status: "unchecked",
        reason: "ai_error",
        model: reviewer.model,
      });
      return "refund";
    }
    const request = {
      questionText: question.text,
      evidenceHint: question.hint,
      mime: opened.mime,
      data,
    };
    const verdict = await this.callWithRetry(reviewer, request);
    if (verdict === "quota") {
      await this.finish(reviewId, {
        ...EMPTY_OUTCOME,
        status: "unchecked",
        reason: "ai_quota",
        model: reviewer.model,
      });
      return "refund";
    }
    if (verdict === "error") {
      await this.finish(reviewId, {
        ...EMPTY_OUTCOME,
        status: "unchecked",
        reason: "ai_error",
        model: reviewer.model,
      });
      return "refund";
    }
    const decision = decideEvidence(verdict);
    await this.finish(reviewId, {
      status: decision.status,
      reason: decision.reason,
      confidence: verdict.confidence,
      note: verdict.note === "" ? null : verdict.note,
      model: verdict.model ?? reviewer.model,
    });
    return "done";
  }

  private async callWithRetry(
    reviewer: EvidenceReviewer,
    request: Parameters<EvidenceReviewer["review"]>[0],
  ): Promise<EvidenceVerdict | "quota" | "error"> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await reviewer.review(request);
      } catch (error) {
        if (error instanceof EvidenceReviewerError && error.quota) {
          return "quota";
        }
        this.logger.warn(
          `Gọi AI kiểm tra minh chứng lỗi: ${error instanceof Error ? error.message : "không rõ"}`,
        );
        if (attempt === 0) {
          await wait(EVIDENCE_REVIEW_RETRY_DELAY_MS);
        }
      }
    }
    return "error";
  }

  private async withinBudget(
    userId: string,
    ai: EvidenceAiSettings,
  ): Promise<boolean> {
    const global = await this.budgets.consume({
      scope: "evidence_review",
      limit: ai.dailyLimit,
      windowSeconds: EVIDENCE_REVIEW_BUDGET_WINDOW_SECONDS,
    });
    if (!global.allowed) {
      return false;
    }
    const user = await this.budgets.consume({
      scope: "evidence_review_user",
      subject: userId,
      limit: ai.userDailyLimit,
      windowSeconds: EVIDENCE_REVIEW_BUDGET_WINDOW_SECONDS,
    });
    return user.allowed;
  }

  private async finish(reviewId: string, outcome: Outcome): Promise<void> {
    await this.db
      .update(evidenceReviews)
      .set({
        status: outcome.status,
        reason: outcome.reason,
        confidence: outcome.confidence,
        note: outcome.note,
        model: outcome.model,
        promptVersion: EVIDENCE_REVIEW_PROMPT_VERSION,
        attempts: sql`${evidenceReviews.attempts} + 1`,
        reviewedAt: new Date(),
      })
      .where(
        and(
          eq(evidenceReviews.id, reviewId),
          eq(evidenceReviews.status, "pending"),
        ),
      );
  }
}

const EMPTY_OUTCOME = { confidence: null, note: null, model: null } as const;
