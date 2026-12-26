import { effectiveEvidenceReview } from "@esg/shared/node";
import { Inject, Injectable } from "@nestjs/common";
import {
  and,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import type { AdminIdentity } from "../admin/admin.types.js";
import { AuditService } from "../audit/audit.service.js";
import { AppError } from "../common/app-error.js";
import { escapeLike } from "../common/pagination.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  adminUsers,
  companies,
  evidenceFiles,
  evidenceReviews,
  files,
  questions,
  reports,
} from "../database/schema/index.js";
import { FilesService, type OpenedFile } from "../files/files.service.js";
import type {
  ListAdminEvidenceQuery,
  OverrideEvidenceInput,
} from "./admin-evidence.schemas.js";

const effectiveStatus = sql<string>`coalesce(${evidenceReviews.overrideStatus}, ${evidenceReviews.status})`;

const listColumns = {
  id: evidenceFiles.id,
  questionCode: evidenceFiles.questionCode,
  questionText: questions.text,
  name: files.originalName,
  mime: files.mime,
  size: files.size,
  createdAt: evidenceFiles.createdAt,
  reportCode: reports.code,
  companyId: companies.id,
  companyName: companies.legalName,
  status: evidenceReviews.status,
  reason: evidenceReviews.reason,
  confidence: evidenceReviews.confidence,
  note: evidenceReviews.note,
  model: evidenceReviews.model,
  reviewedAt: evidenceReviews.reviewedAt,
  overrideStatus: evidenceReviews.overrideStatus,
  overrideNote: evidenceReviews.overrideNote,
  overriddenAt: evidenceReviews.overriddenAt,
  overriddenByName: adminUsers.name,
};

@Injectable()
export class AdminEvidenceService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  private filters(query: ListAdminEvidenceQuery): SQL | undefined {
    const search =
      query.q === undefined || query.q === ""
        ? undefined
        : `%${escapeLike(query.q)}%`;
    return and(
      query.result === undefined
        ? undefined
        : eq(effectiveStatus, query.result),
      query.overridden === "yes"
        ? isNotNull(evidenceReviews.overrideStatus)
        : undefined,
      query.overridden === "no"
        ? isNull(evidenceReviews.overrideStatus)
        : undefined,
      search === undefined
        ? undefined
        : or(
            ilike(reports.code, search),
            ilike(companies.legalName, search),
            ilike(files.originalName, search),
            ilike(evidenceFiles.questionCode, search),
          ),
    );
  }

  private base() {
    return this.db
      .select(listColumns)
      .from(evidenceFiles)
      .innerJoin(
        evidenceReviews,
        eq(evidenceReviews.evidenceFileId, evidenceFiles.id),
      )
      .innerJoin(files, eq(files.id, evidenceFiles.fileId))
      .innerJoin(reports, eq(reports.id, evidenceFiles.reportId))
      .innerJoin(companies, eq(companies.id, reports.companyId))
      .leftJoin(
        questions,
        and(
          eq(questions.bankId, reports.bankVersionId),
          eq(questions.code, evidenceFiles.questionCode),
        ),
      )
      .leftJoin(
        adminUsers,
        eq(adminUsers.id, evidenceReviews.overriddenByAdminId),
      );
  }

  async list(query: ListAdminEvidenceQuery) {
    const where = this.filters(query);
    const countWhere = this.filters({ ...query, result: undefined });
    const [rows, totals, summary] = await Promise.all([
      this.base()
        .where(where)
        .orderBy(desc(evidenceFiles.createdAt), desc(evidenceFiles.id))
        .limit(query.limit)
        .offset(query.offset),
      this.db
        .select({ total: count() })
        .from(evidenceFiles)
        .innerJoin(
          evidenceReviews,
          eq(evidenceReviews.evidenceFileId, evidenceFiles.id),
        )
        .innerJoin(files, eq(files.id, evidenceFiles.fileId))
        .innerJoin(reports, eq(reports.id, evidenceFiles.reportId))
        .innerJoin(companies, eq(companies.id, reports.companyId))
        .where(where),
      this.db
        .select({ result: effectiveStatus, total: count() })
        .from(evidenceFiles)
        .innerJoin(
          evidenceReviews,
          eq(evidenceReviews.evidenceFileId, evidenceFiles.id),
        )
        .innerJoin(files, eq(files.id, evidenceFiles.fileId))
        .innerJoin(reports, eq(reports.id, evidenceFiles.reportId))
        .innerJoin(companies, eq(companies.id, reports.companyId))
        .where(countWhere)
        .groupBy(effectiveStatus),
    ]);
    return {
      items: rows.map((row) => this.toItem(row)),
      total: totals[0]?.total ?? 0,
      counts: {
        valid: summary.find((entry) => entry.result === "valid")?.total ?? 0,
        invalid:
          summary.find((entry) => entry.result === "invalid")?.total ?? 0,
        unchecked:
          summary.find((entry) => entry.result === "unchecked")?.total ?? 0,
        pending:
          summary.find((entry) => entry.result === "pending")?.total ?? 0,
      },
    };
  }

  private toItem(
    row: Awaited<ReturnType<AdminEvidenceService["fetchOne"]>> extends infer R
      ? NonNullable<R>
      : never,
  ) {
    return {
      id: row.id,
      questionCode: row.questionCode,
      questionText: row.questionText,
      name: row.name,
      mime: row.mime,
      size: row.size,
      createdAt: row.createdAt.toISOString(),
      reportCode: row.reportCode,
      companyId: row.companyId,
      companyName: row.companyName,
      ai: {
        status: row.status,
        reason: row.reason,
        confidence: row.confidence,
        note: row.note,
        model: row.model,
        reviewedAt: row.reviewedAt?.toISOString() ?? null,
      },
      override:
        row.overrideStatus === null
          ? null
          : {
              status: row.overrideStatus,
              note: row.overrideNote ?? "",
              adminName: row.overriddenByName,
              at: row.overriddenAt?.toISOString() ?? null,
            },
      effective: effectiveEvidenceReview({
        status: row.status,
        reason: row.reason,
        overrideStatus: row.overrideStatus,
      }),
    };
  }

  private async fetchOne(id: string) {
    const [row] = await this.base().where(eq(evidenceFiles.id, id)).limit(1);
    return row;
  }

  async override(
    id: string,
    input: OverrideEvidenceInput,
    actor: AdminIdentity,
    ip: string,
  ) {
    const current = await this.fetchOne(id);
    if (current === undefined) {
      throw new AppError(
        404,
        "evidence_not_found",
        "Tệp minh chứng này không còn tồn tại. Hãy tải lại trang.",
      );
    }
    await this.db.transaction(async (tx) => {
      await tx
        .update(evidenceReviews)
        .set(
          input.status === null
            ? {
                overrideStatus: null,
                overrideNote: null,
                overriddenByAdminId: null,
                overriddenAt: null,
              }
            : {
                overrideStatus: input.status,
                overrideNote: input.note,
                overriddenByAdminId: actor.adminId,
                overriddenAt: new Date(),
              },
        )
        .where(eq(evidenceReviews.evidenceFileId, id));
      await this.audit.record(
        {
          actorType: "admin",
          actorId: actor.adminId,
          action:
            input.status === null
              ? "evidence.override_clear"
              : "evidence.override",
          entity: "evidence",
          entityId: id,
          meta: {
            reportCode: current.reportCode,
            questionCode: current.questionCode,
            before: current.overrideStatus ?? current.status,
            after: input.status ?? current.status,
            ...(input.status === null ? {} : { note: input.note }),
          },
          ip,
        },
        tx,
      );
    });
    const updated = await this.fetchOne(id);
    if (updated === undefined) {
      throw new AppError(
        404,
        "evidence_not_found",
        "Tệp minh chứng này không còn tồn tại. Hãy tải lại trang.",
      );
    }
    return this.toItem(updated);
  }

  async open(
    id: string,
    actor: AdminIdentity,
    ip: string,
  ): Promise<OpenedFile> {
    const [row] = await this.db
      .select({
        fileId: evidenceFiles.fileId,
        reportCode: reports.code,
        questionCode: evidenceFiles.questionCode,
      })
      .from(evidenceFiles)
      .innerJoin(reports, eq(reports.id, evidenceFiles.reportId))
      .where(eq(evidenceFiles.id, id))
      .limit(1);
    const opened = row === undefined ? null : await this.files.open(row.fileId);
    if (row === undefined || opened === null) {
      throw new AppError(404, "file_not_found", "Không tìm thấy tệp này.");
    }
    try {
      await this.audit.record({
        actorType: "admin",
        actorId: actor.adminId,
        action: "evidence.download",
        entity: "evidence",
        entityId: id,
        meta: { reportCode: row.reportCode, questionCode: row.questionCode },
        ip,
      });
    } catch (error) {
      opened.stream.destroy();
      throw error;
    }
    return opened;
  }
}
