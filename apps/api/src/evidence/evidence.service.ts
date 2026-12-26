import { effectiveEvidenceReview, type EvidenceReview } from "@esg/shared/node";
import { Inject, Injectable } from "@nestjs/common";
import { and, asc, count, eq } from "drizzle-orm";

import type { AuthUser } from "../auth/auth.types.js";
import { AppError } from "../common/app-error.js";
import type { UploadedFile } from "../common/uploads.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  evidenceFiles,
  evidenceReviews,
  files,
  questions,
  reports,
} from "../database/schema/index.js";
import { FilesService, type OpenedFile } from "../files/files.service.js";
import { requireOwnedReport } from "../reports/owned-report.js";
import {
  EVIDENCE_REVIEW_MAX_ATTEMPTS,
  MAX_EVIDENCE_PER_QUESTION,
} from "./evidence.constants.js";
import {
  EvidenceReviewService,
  type ReportReviewStart,
} from "./evidence-review.service.js";

export interface EvidenceItem {
  id: string;
  questionCode: string;
  name: string | null;
  mime: string;
  size: number;
  createdAt: string;
  review: EvidenceReview;
}

const notFound = (): AppError =>
  new AppError(404, "evidence_not_found", "Không tìm thấy tệp minh chứng.");

@Injectable()
export class EvidenceService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(EvidenceReviewService)
    private readonly reviews: EvidenceReviewService,
  ) {}

  async upload(
    user: AuthUser,
    input: { reportCode: string; questionCode: string; file: UploadedFile },
  ): Promise<EvidenceItem> {
    const report = await requireOwnedReport(
      this.db,
      input.reportCode,
      user.userId,
    );

    const [question] = await this.db
      .select({ id: questions.id })
      .from(questions)
      .where(
        and(
          eq(questions.bankId, report.bankVersionId),
          eq(questions.code, input.questionCode),
        ),
      )
      .limit(1);
    if (question === undefined) {
      throw new AppError(
        400,
        "invalid_question",
        "Mã câu hỏi không tồn tại trong bộ câu hỏi của báo cáo.",
      );
    }

    const [existing] = await this.db
      .select({ total: count() })
      .from(evidenceFiles)
      .where(
        and(
          eq(evidenceFiles.reportId, report.id),
          eq(evidenceFiles.questionCode, input.questionCode),
        ),
      );
    if ((existing?.total ?? 0) >= MAX_EVIDENCE_PER_QUESTION) {
      throw new AppError(
        409,
        "evidence_limit",
        `Mỗi câu hỏi chỉ đính kèm tối đa ${MAX_EVIDENCE_PER_QUESTION} tệp.`,
      );
    }

    const stored = await this.files.upload({
      buffer: input.file.buffer,
      kind: "evidence",
      ownerUserId: user.userId,
      originalName: input.file.originalname,
    });
    const initial = await this.reviews.uploadReview();
    let created: { item: EvidenceItem; reviewId: string | null };
    try {
      created = await this.db.transaction(async (tx) => {
        await tx
          .select({ id: reports.id })
          .from(reports)
          .where(eq(reports.id, report.id))
          .for("update");
        const [again] = await tx
          .select({ total: count() })
          .from(evidenceFiles)
          .where(
            and(
              eq(evidenceFiles.reportId, report.id),
              eq(evidenceFiles.questionCode, input.questionCode),
            ),
          );
        if ((again?.total ?? 0) >= MAX_EVIDENCE_PER_QUESTION) {
          throw new AppError(
            409,
            "evidence_limit",
            `Mỗi câu hỏi chỉ đính kèm tối đa ${MAX_EVIDENCE_PER_QUESTION} tệp.`,
          );
        }
        const [row] = await tx
          .insert(evidenceFiles)
          .values({
            reportId: report.id,
            questionCode: input.questionCode,
            fileId: stored.id,
            uploadedByUserId: user.userId,
          })
          .returning({
            id: evidenceFiles.id,
            createdAt: evidenceFiles.createdAt,
          });
        if (row === undefined) {
          throw new Error("Không ghi được minh chứng");
        }
        await this.files.markReferenced(tx, [stored.id]);
        const [review] = await tx
          .insert(evidenceReviews)
          .values({
            evidenceFileId: row.id,
            status: initial.status,
            reason: initial.reason,
            reviewedAt: initial.status === "pending" ? null : new Date(),
          })
          .returning({ id: evidenceReviews.id });
        if (review === undefined) {
          throw new Error("Không ghi được kết quả kiểm tra minh chứng");
        }
        return {
          reviewId: initial.status === "pending" ? review.id : null,
          item: {
            id: row.id,
            questionCode: input.questionCode,
            name: input.file.originalname.slice(0, 200),
            mime: stored.mime,
            size: stored.size,
            createdAt: row.createdAt.toISOString(),
            review: { status: initial.status, reason: initial.reason },
          },
        };
      });
    } catch (error) {
      await this.files.markDeleted(this.db, [stored.id]).catch(() => undefined);
      throw error;
    }
    if (created.reviewId !== null) {
      this.reviews.schedule(created.reviewId, user.userId);
    }
    return created.item;
  }

  async list(
    user: AuthUser,
    reportCode: string,
  ): Promise<{ evidence: EvidenceItem[] }> {
    const report = await requireOwnedReport(this.db, reportCode, user.userId);
    await this.reviews.expireStale(report.id);
    const rows = await this.db
      .select({
        id: evidenceFiles.id,
        questionCode: evidenceFiles.questionCode,
        name: files.originalName,
        mime: files.mime,
        size: files.size,
        createdAt: evidenceFiles.createdAt,
        status: evidenceReviews.status,
        reason: evidenceReviews.reason,
        overrideStatus: evidenceReviews.overrideStatus,
      })
      .from(evidenceFiles)
      .innerJoin(files, eq(files.id, evidenceFiles.fileId))
      .leftJoin(
        evidenceReviews,
        eq(evidenceReviews.evidenceFileId, evidenceFiles.id),
      )
      .where(eq(evidenceFiles.reportId, report.id))
      .orderBy(asc(evidenceFiles.createdAt), asc(evidenceFiles.id));
    return {
      evidence: rows.map(
        ({ status, reason, overrideStatus, createdAt, ...row }) => ({
          ...row,
          createdAt: createdAt.toISOString(),
          review: effectiveEvidenceReview({ status, reason, overrideStatus }),
        }),
      ),
    };
  }

  async startReviews(
    user: AuthUser,
    reportCode: string,
  ): Promise<ReportReviewStart> {
    const report = await requireOwnedReport(this.db, reportCode, user.userId);
    return this.reviews.queueReport(user.userId, report.id);
  }

  async recheck(user: AuthUser, evidenceId: string): Promise<EvidenceItem> {
    const row = await this.findOwned(user, evidenceId);
    const [review] = await this.db
      .select({
        id: evidenceReviews.id,
        status: evidenceReviews.status,
        attempts: evidenceReviews.attempts,
        overrideStatus: evidenceReviews.overrideStatus,
      })
      .from(evidenceReviews)
      .where(eq(evidenceReviews.evidenceFileId, row.id))
      .limit(1);
    if (
      review !== undefined &&
      review.overrideStatus === null &&
      review.status !== "pending"
    ) {
      if (review.attempts >= EVIDENCE_REVIEW_MAX_ATTEMPTS) {
        throw new AppError(
          409,
          "evidence_review_limit",
          "Tệp này đã được kiểm tra lại quá nhiều lần.",
        );
      }
      const initial = await this.reviews.initialReview();
      await this.db
        .update(evidenceReviews)
        .set({
          status: initial.status,
          reason: initial.reason,
          confidence: null,
          note: null,
          reviewedAt: initial.status === "pending" ? null : new Date(),
        })
        .where(eq(evidenceReviews.id, review.id));
      if (initial.status === "pending") {
        this.reviews.schedule(review.id, user.userId);
      }
    }
    return this.itemOf(row.id);
  }

  private async itemOf(evidenceId: string): Promise<EvidenceItem> {
    const [row] = await this.db
      .select({
        id: evidenceFiles.id,
        questionCode: evidenceFiles.questionCode,
        name: files.originalName,
        mime: files.mime,
        size: files.size,
        createdAt: evidenceFiles.createdAt,
        status: evidenceReviews.status,
        reason: evidenceReviews.reason,
        overrideStatus: evidenceReviews.overrideStatus,
      })
      .from(evidenceFiles)
      .innerJoin(files, eq(files.id, evidenceFiles.fileId))
      .leftJoin(
        evidenceReviews,
        eq(evidenceReviews.evidenceFileId, evidenceFiles.id),
      )
      .where(eq(evidenceFiles.id, evidenceId))
      .limit(1);
    if (row === undefined) {
      throw notFound();
    }
    const { status, reason, overrideStatus, createdAt, ...rest } = row;
    return {
      ...rest,
      createdAt: createdAt.toISOString(),
      review: effectiveEvidenceReview({ status, reason, overrideStatus }),
    };
  }

  async open(user: AuthUser, evidenceId: string): Promise<OpenedFile> {
    const row = await this.findOwned(user, evidenceId);
    const opened = await this.files.open(row.fileId);
    if (opened === null) {
      throw notFound();
    }
    return opened;
  }

  async remove(user: AuthUser, evidenceId: string): Promise<void> {
    const row = await this.findOwned(user, evidenceId);
    await this.db.transaction(async (tx) => {
      await tx.delete(evidenceFiles).where(eq(evidenceFiles.id, row.id));
      await this.files.markDeleted(tx, [row.fileId]);
    });
  }

  private async findOwned(
    user: AuthUser,
    evidenceId: string,
  ): Promise<{ id: string; fileId: string }> {
    const [row] = await this.db
      .select({ id: evidenceFiles.id, fileId: evidenceFiles.fileId })
      .from(evidenceFiles)
      .innerJoin(reports, eq(reports.id, evidenceFiles.reportId))
      .where(
        and(
          eq(evidenceFiles.id, evidenceId),
          eq(reports.ownerUserId, user.userId),
        ),
      )
      .limit(1);
    if (row === undefined) {
      throw notFound();
    }
    return row;
  }
}
