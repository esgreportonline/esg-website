import { Inject, Injectable } from "@nestjs/common";
import { and, count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";

import { AuditService } from "../audit/audit.service.js";
import type { AdminIdentity } from "../admin/admin.types.js";
import { AppError } from "../common/app-error.js";
import { EXPORT_ROW_LIMIT, escapeLike } from "../common/pagination.js";
import { phoneMatch } from "../common/phone-search.js";
import { hasCareData, isAutoRemovable, isRetentionHeld, isVerified } from "../companies/care-data.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import { adminUsers, companies, consents, reportExports, reports } from "../database/schema/index.js";
import { FilesService, type OpenedFile } from "../files/files.service.js";
import { ReportLifecycleService } from "../reports/report-lifecycle.service.js";
import {
  ABANDONED_REPORT_MAX_AGE_DAYS,
  EMPTY_COMPANY_MAX_AGE_DAYS,
  UNATTACHED_EXPORT_MAX_AGE_HOURS,
} from "../reports/reports.constants.js";
import { buildTableFile, type ExportFormat, type TableFile } from "../table-export/table-export.js";
import type { ListCustomersQuery, UpdateCustomerInput } from "./customers.schemas.js";

const reportCount = sql<number>`(select count(*)::int from reports r where r.company_id = companies.id)`;
const advisoryConsent = sql<boolean | null>`(select c.granted from consents c where c.company_id = companies.id and c.kind = 'advisory' order by c.created_at desc limit 1)`;

const noOwnedReport = sql`not exists (
  select 1 from reports r where r.company_id = companies.id and r.owner_user_id is not null
)`;
const pendingRemoval = sql`(${isAutoRemovable} and ${noOwnedReport})`;
const keptForCare = sql<boolean>`(not ${isVerified} and ${hasCareData} and not ${isRetentionHeld} and ${noOwnedReport})`;
const autoRemoveAt = sql<Date | null>`(
  case when ${pendingRemoval} then coalesce(
    (
      select max(coalesce(
        (select max(e.created_at) from report_exports e where e.report_id = r.id)
          + make_interval(hours => ${UNATTACHED_EXPORT_MAX_AGE_HOURS}),
        r.created_at + make_interval(days => ${ABANDONED_REPORT_MAX_AGE_DAYS})
      ))
      from reports r
      where r.company_id = companies.id
    ),
    companies.updated_at + make_interval(days => ${EMPTY_COMPANY_MAX_AGE_DAYS})
  ) end
)`.mapWith(companies.createdAt);

const listColumns = {
  id: companies.id,
  legalName: companies.legalName,
  tradeName: companies.tradeName,
  taxCode: companies.taxCode,
  primarySector: companies.primarySector,
  headcountTier: companies.headcountTier,
  contactName: companies.contactName,
  contactEmail: companies.contactEmail,
  contactPhone: companies.contactPhone,
  careStatus: companies.careStatus,
  nextContactAt: companies.nextContactAt,
  firstContactedAt: companies.firstContactedAt,
  careNote: companies.careNote,
  assignedAdminId: companies.assignedAdminId,
  createdAt: companies.createdAt,
  reportCount,
  advisoryConsent,
  autoRemoveAt,
  keptForCare,
  verified: isVerified,
  retentionHeldAt: companies.retentionHeldAt,
};

function iso(value: Date | null): string | null {
  return value === null ? null : value.toISOString();
}

function expiry(createdAt: Date, ownerUserId: string | null, held: boolean): string | null {
  return ownerUserId === null && !held
    ? new Date(createdAt.getTime() + UNATTACHED_EXPORT_MAX_AGE_HOURS * 3_600_000).toISOString()
    : null;
}

function view(row: {
  id: string;
  legalName: string;
  tradeName: string | null;
  taxCode: string | null;
  primarySector: string | null;
  headcountTier: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  careStatus: string;
  nextContactAt: Date | null;
  firstContactedAt: Date | null;
  careNote: string | null;
  assignedAdminId: string | null;
  createdAt: Date;
  reportCount: number;
  advisoryConsent: boolean | null;
  autoRemoveAt: Date | null;
  keptForCare: boolean;
  verified: boolean;
  retentionHeldAt: Date | null;
}) {
  return {
    ...row,
    retentionHeldAt: iso(row.retentionHeldAt),
    nextContactAt: iso(row.nextContactAt),
    firstContactedAt: iso(row.firstContactedAt),
    createdAt: row.createdAt.toISOString(),
    autoRemoveAt: iso(row.autoRemoveAt),
  };
}

@Injectable()
export class CustomersService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(ReportLifecycleService) private readonly lifecycle: ReportLifecycleService,
  ) {}

  async list(query: ListCustomersQuery) {
    const where = this.filters(query);
    const [rows, totals] = await Promise.all([
      this.db
        .select(listColumns)
        .from(companies)
        .where(where)
        .orderBy(...this.ordering(query))
        .limit(query.limit)
        .offset(query.offset),
      this.db.select({ total: count() }).from(companies).where(where),
    ]);
    return { items: rows.map(view), total: totals[0]?.total ?? 0 };
  }

  async detail(id: string) {
    const [row] = await this.db.select(listColumns).from(companies).where(eq(companies.id, id)).limit(1);
    if (row === undefined) {
      throw new AppError(404, "not_found", "Không tìm thấy khách hàng.");
    }
    const [reportRows, exportRows, consentRows, assignee] = await Promise.all([
      this.db
        .select({
          code: reports.code,
          status: reports.status,
          lastExportAt: reports.lastExportAt,
          createdAt: reports.createdAt,
        })
        .from(reports)
        .where(eq(reports.companyId, id))
        .orderBy(desc(reports.createdAt)),
      this.db
        .select({
          exportId: reportExports.exportCode,
          reportCode: reports.code,
          createdAt: reportExports.createdAt,
          locale: reportExports.locale,
          status: reportExports.status,
          pdfFileId: reportExports.pdfFileId,
          docxFileId: reportExports.docxFileId,
          ownerUserId: reports.ownerUserId,
        })
        .from(reportExports)
        .innerJoin(reports, eq(reports.id, reportExports.reportId))
        .where(eq(reports.companyId, id))
        .orderBy(desc(reportExports.createdAt), desc(reportExports.id)),
      this.db
        .select({
          kind: consents.kind,
          granted: consents.granted,
          grantedAt: consents.grantedAt,
          textVersion: consents.textVersion,
        })
        .from(consents)
        .where(eq(consents.companyId, id))
        .orderBy(desc(consents.createdAt)),
      row.assignedAdminId === null
        ? Promise.resolve([])
        : this.db
            .select({ id: adminUsers.id, name: adminUsers.name })
            .from(adminUsers)
            .where(eq(adminUsers.id, row.assignedAdminId))
            .limit(1),
    ]);
    const held = row.retentionHeldAt !== null;
    return {
      ...view(row),
      assignee: assignee[0] ?? null,
      reports: reportRows.map((report) => ({
        code: report.code,
        status: report.status,
        lastExportAt: iso(report.lastExportAt),
        createdAt: report.createdAt.toISOString(),
      })),
      exports: exportRows.map((row) => ({
        exportId: row.exportId,
        reportCode: row.reportCode,
        createdAt: row.createdAt.toISOString(),
        locale: row.locale,
        status: row.status,
        pdf: row.pdfFileId !== null,
        docx: row.docxFileId !== null,
        expiresAt: expiry(row.createdAt, row.ownerUserId, held),
      })),
      consents: consentRows.map((consent) => ({
        ...consent,
        grantedAt: consent.grantedAt.toISOString(),
      })),
    };
  }

  async exportFile(
    id: string,
    exportId: string,
    format: "pdf" | "docx",
    actor: AdminIdentity,
    ip: string,
  ): Promise<OpenedFile> {
    const [row] = await this.db
      .select({
        reportCode: reports.code,
        pdfFileId: reportExports.pdfFileId,
        docxFileId: reportExports.docxFileId,
      })
      .from(reportExports)
      .innerJoin(reports, eq(reports.id, reportExports.reportId))
      .where(and(eq(reportExports.exportCode, exportId), eq(reports.companyId, id)))
      .limit(1);
    if (row === undefined) {
      throw new AppError(404, "report_not_found", "Bản xuất này không còn tồn tại. Hãy tải lại trang.");
    }
    const fileId = format === "pdf" ? row.pdfFileId : row.docxFileId;
    const opened = fileId === null ? null : await this.files.open(fileId);
    if (opened === null) {
      throw new AppError(404, "file_not_found", "Không tìm thấy tệp này.");
    }
    try {
      await this.audit.record({
        actorType: "admin",
        actorId: actor.adminId,
        action: "customer.report_download",
        entity: "company",
        entityId: id,
        meta: { reportCode: row.reportCode, exportId, format },
        ip,
      });
    } catch (error) {
      opened.stream.destroy();
      throw error;
    }
    return opened;
  }

  async update(id: string, input: UpdateCustomerInput, actor: AdminIdentity, ip: string) {
    if (input.assignedAdminId !== undefined && input.assignedAdminId !== null) {
      const [assignee] = await this.db
        .select({ id: adminUsers.id })
        .from(adminUsers)
        .where(and(eq(adminUsers.id, input.assignedAdminId), eq(adminUsers.active, true)))
        .limit(1);
      if (assignee === undefined) {
        throw new AppError(400, "invalid_assignee", "Người phụ trách không tồn tại hoặc đã bị vô hiệu hóa.");
      }
    }

    await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select({
          careStatus: companies.careStatus,
          firstContactedAt: companies.firstContactedAt,
          retentionHeldAt: companies.retentionHeldAt,
        })
        .from(companies)
        .where(eq(companies.id, id))
        .for("update");
      if (current === undefined) {
        throw new AppError(404, "not_found", "Không tìm thấy khách hàng.");
      }
      const holdChange = input.retentionHold;
      const startsContact =
        input.careStatus !== undefined &&
        input.careStatus !== "new" &&
        current.firstContactedAt === null;
      await tx
        .update(companies)
        .set({
          ...(input.careStatus === undefined ? {} : { careStatus: input.careStatus }),
          ...(input.nextContactAt === undefined
            ? {}
            : { nextContactAt: input.nextContactAt === null ? null : new Date(input.nextContactAt) }),
          ...(input.careNote === undefined ? {} : { careNote: input.careNote }),
          ...(input.assignedAdminId === undefined ? {} : { assignedAdminId: input.assignedAdminId }),
          ...(startsContact ? { firstContactedAt: new Date() } : {}),
          ...(holdChange === undefined ? {} : { retentionHeldAt: holdChange ? (current.retentionHeldAt ?? new Date()) : null }),
          updatedAt: new Date(),
        })
        .where(eq(companies.id, id));
      const careKeys = Object.keys(input).filter((key) => key !== "retentionHold");
      if (careKeys.length > 0) {
        await this.audit.record(
          {
            actorType: "admin",
            actorId: actor.adminId,
            action: "customer.update",
            entity: "company",
            entityId: id,
            meta: {
              changed: careKeys,
              ...(input.careStatus === undefined
                ? {}
                : { from: current.careStatus, to: input.careStatus }),
            },
            ip,
          },
          tx,
        );
      }
      if (holdChange !== undefined && holdChange !== (current.retentionHeldAt !== null)) {
        await this.audit.record(
          {
            actorType: "admin",
            actorId: actor.adminId,
            action: "customer.retention_hold",
            entity: "company",
            entityId: id,
            meta: { held: holdChange },
            ip,
          },
          tx,
        );
      }
    });
    return this.detail(id);
  }

  async remove(id: string, actor: AdminIdentity, ip: string): Promise<void> {
    const found = await this.lifecycle.removeCompany(id, async (tx, removed) => {
      await this.audit.record(
        {
          actorType: "admin",
          actorId: actor.adminId,
          action: "customer.delete",
          entity: "company",
          entityId: id,
          meta: { ...removed },
          ip,
        },
        tx,
      );
    });
    if (!found) {
      throw new AppError(404, "not_found", "Không tìm thấy khách hàng.");
    }
  }

  async export(
    query: ListCustomersQuery,
    format: ExportFormat,
    actor: AdminIdentity,
    ip: string,
  ): Promise<TableFile> {
    const rows = await this.db
      .select(listColumns)
      .from(companies)
      .where(this.filters(query))
      .orderBy(...this.ordering(query))
      .limit(EXPORT_ROW_LIMIT);
    await this.audit.record({
      actorType: "admin",
      actorId: actor.adminId,
      action: "customer.export",
      entity: "company",
      meta: { format, rows: rows.length },
      ip,
    });
    return buildTableFile({
      format,
      baseName: "khach-hang",
      sheetName: "Khách hàng",
      rows,
      columns: [
        { header: "Tên pháp lý", value: (row) => row.legalName },
        { header: "Tên thương mại", value: (row) => row.tradeName },
        { header: "Mã số thuế", value: (row) => row.taxCode },
        { header: "Ngành chính", value: (row) => row.primarySector },
        { header: "Quy mô", value: (row) => row.headcountTier },
        { header: "Người liên hệ", value: (row) => row.contactName },
        { header: "Email", value: (row) => row.contactEmail },
        { header: "Điện thoại", value: (row) => row.contactPhone },
        { header: "Số báo cáo", value: (row) => row.reportCount },
        {
          header: "Đồng ý tư vấn",
          value: (row) => (row.advisoryConsent === null ? "" : row.advisoryConsent ? "có" : "không"),
        },
        { header: "Trạng thái chăm sóc", value: (row) => row.careStatus },
        { header: "Liên hệ tiếp theo", value: (row) => row.nextContactAt },
        { header: "Ghi chú", value: (row) => row.careNote },
        { header: "Ngày tạo", value: (row) => row.createdAt },
        { header: "Tự xóa sau", value: (row) => row.autoRemoveAt },
        { header: "Đang giữ lại", value: (row) => (row.retentionHeldAt === null ? "" : "có") },
      ],
    });
  }

  private ordering(query: ListCustomersQuery): SQL[] {
    const newestFirst = [desc(companies.createdAt), desc(companies.id)];
    return query.autoRemove === undefined ? newestFirst : [sql`${autoRemoveAt} asc`, ...newestFirst];
  }

  private filters(query: ListCustomersQuery): SQL | undefined {
    const conditions: SQL[] = [];
    if (query.autoRemove !== undefined) {
      conditions.push(pendingRemoval);
    }
    if (query.retentionHold !== undefined) {
      conditions.push(isRetentionHeld);
    }
    if (query.careStatus !== undefined) {
      conditions.push(eq(companies.careStatus, query.careStatus));
    }
    if (query.assignedAdminId !== undefined) {
      conditions.push(eq(companies.assignedAdminId, query.assignedAdminId));
    }
    if (query.q !== undefined) {
      const pattern = `%${escapeLike(query.q)}%`;
      const match = or(
        ilike(companies.legalName, pattern),
        ilike(companies.tradeName, pattern),
        ilike(companies.contactEmail, pattern),
        ilike(companies.taxCode, pattern),
        phoneMatch(companies.contactPhone, query.q),
      );
      if (match !== undefined) {
        conditions.push(match);
      }
    }
    return conditions.length === 0 ? undefined : and(...conditions);
  }
}
