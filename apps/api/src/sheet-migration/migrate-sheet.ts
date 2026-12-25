import { createHash } from "node:crypto";
import { basename } from "node:path";

import { RETENTION, postImagePath, postInputSchema, reportSnapshotSchema, statItemSchema } from "@esg/shared/node";
import { and, eq, sql } from "drizzle-orm";

import type { Database } from "../database/client.js";
import {
  companies,
  consents,
  feedbacks,
  files,
  inquiries,
  postFiles,
  posts,
  questionBanks,
  reportExports,
  reports,
  achievementStats,
  translations,
  users,
  type FileKind,
} from "../database/schema/index.js";
import { detectFileType } from "../files/detect-file-type.js";
import { FILE_RULES, type UploadKind } from "../files/file-rules.js";
import type { StorageService } from "../files/storage.service.js";
import { hashText } from "../translation/hash.js";
import { ensurePostCategory } from "../post-categories/ensure-category.js";
import { formatPublishDate, parsePublishDate } from "../posts/publish-date.js";
import { DriveIndex, extractDriveId, readDriveFile } from "./drive-files.js";
import { readWorkbook, type SheetRow, type SheetTable } from "./sheet-reader.js";
import {
  blankToNull,
  parseBrand,
  parseConsent,
  parseContactConsent,
  parseEmail,
  parseExportStatus,
  parseHeadcount,
  parseIndustry,
  parseInquiryKind,
  parseInquiryPriority,
  parseInquiryStatus,
  parseLocale,
  parseReportPeriod,
  parseSheetTime,
  parsePostStatus,
  parseYes,
} from "./sheet-values.js";
import { KNOWN_COLUMNS, TAB, TAB_REQUESTS } from "./tabs.js";

const REPORT_CODE = /^ESG-\d{8}-[A-Z0-9]{4}$/;
const LEGACY_VERSION = "legacy-sheet";
const HASH_FORMAT = /^[0-9a-f]{16}$/;

export interface MigrateOptions {
  readonly workbookPath: string;
  readonly driveDir: string | null;
  readonly dryRun: boolean;
  readonly allowMissingFiles: boolean;
  readonly downloadImages?: boolean;
  readonly storage: StorageService | null;
  readonly now?: Date;
}

export interface TabResult {
  readonly tab: string;
  read: number;
  imported: number;
  skipped: number;
  rejected: number;
}

export interface Reject {
  readonly tab: string;
  readonly row: number;
  readonly key: string;
  readonly reason: string;
}

export interface MigrationReport {
  readonly dryRun: boolean;
  readonly tabs: TabResult[];
  readonly rejects: Reject[];
  readonly warnings: string[];
  filesStored: number;
  fileBytes: number;
}

class RowRejected extends Error {}

function reject(reason: string): never {
  throw new RowRejected(reason);
}

interface Context {
  readonly tx: Database;
  readonly options: MigrateOptions;
  readonly report: MigrationReport;
  readonly drive: DriveIndex;
  readonly writtenKeys: string[];
  readonly now: Date;
}

function cell(row: SheetRow, column: string): string {
  return row.cells[column] ?? "";
}

function startTab(context: Context, tab: string, table: SheetTable | undefined): TabResult {
  const result: TabResult = { tab, read: table?.rows.length ?? 0, imported: 0, skipped: 0, rejected: 0 };
  context.report.tabs.push(result);
  if (table !== undefined) {
    const known = new Set(KNOWN_COLUMNS[tab] ?? []);
    const unknown = table.headers.filter((header) => header !== "" && !known.has(header));
    if (unknown.length > 0) {
      context.report.warnings.push(`Tab "${tab}" có cột không được chuyển: ${unknown.join(", ")}.`);
    }
  }
  return result;
}

async function processRows(
  context: Context,
  result: TabResult,
  table: SheetTable | undefined,
  keyColumn: string,
  handle: (tx: Database, row: SheetRow) => Promise<"imported" | "skipped">,
): Promise<void> {
  for (const row of table?.rows ?? []) {
    try {
      const outcome = await context.tx.transaction((savepoint) => handle(savepoint as unknown as Database, row));
      result[outcome] += 1;
    } catch (error) {
      result.rejected += 1;
      context.report.rejects.push({
        tab: result.tab,
        row: row.rowNumber,
        key: cell(row, keyColumn),
        reason: error instanceof RowRejected ? error.message : `Lỗi ghi database: ${errorText(error)}`,
      });
    }
  }
}

function errorText(error: unknown): string {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : null;
  return cause ?? (error instanceof Error ? error.message : String(error));
}

interface StoredFileRef {
  readonly id: string | null;
  readonly size: number;
}

async function storeFile(
  context: Context,
  tx: Database,
  path: string,
  kind: UploadKind,
  originalName: string | null,
  ownerUserId: string | null,
): Promise<StoredFileRef> {
  return storeBuffer(context, tx, await readDriveFile(path), path, kind, originalName, ownerUserId);
}

async function storeBuffer(
  context: Context,
  tx: Database,
  buffer: Buffer,
  path: string,
  kind: UploadKind,
  originalName: string | null,
  ownerUserId: string | null,
): Promise<StoredFileRef> {
  const rule = FILE_RULES[kind];
  if (buffer.length === 0) {
    reject(`Tệp rỗng: ${path}`);
  }
  if (buffer.length > rule.maxBytes) {
    reject(`Tệp vượt giới hạn ${Math.round(rule.maxBytes / 1024 / 1024)} MB: ${path}`);
  }
  const mime = detectFileType(buffer);
  if (mime === null || !rule.mimes.includes(mime)) {
    reject(`Tệp không đúng loại cho phép (${kind}): ${path}`);
  }
  if (context.options.dryRun || context.options.storage === null) {
    return { id: null, size: buffer.length };
  }
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const storageKey = await context.options.storage.write(buffer);
  context.writtenKeys.push(storageKey);
  const [row] = await tx
    .insert(files)
    .values({
      storageKey,
      kind: kind as FileKind,
      mime,
      size: buffer.length,
      sha256,
      ownerUserId,
      originalName: originalName?.slice(0, 200) ?? null,
      referencedAt: context.now,
    })
    .returning({ id: files.id });
  if (row === undefined) {
    throw new Error("Không ghi được dòng tệp");
  }
  context.report.filesStored += 1;
  context.report.fileBytes += buffer.length;
  return { id: row.id, size: buffer.length };
}

async function publishedBankId(tx: Database): Promise<string | null> {
  const [bank] = await tx
    .select({ id: questionBanks.id })
    .from(questionBanks)
    .where(eq(questionBanks.status, "published"))
    .limit(1);
  return bank?.id ?? null;
}

async function importCompanies(context: Context, table: SheetTable | undefined): Promise<void> {
  const result = startTab(context, TAB.companies, table);
  const bankId = await publishedBankId(context.tx);
  if (table !== undefined && table.rows.length > 0 && bankId === null) {
    throw new Error("Chưa có bộ câu hỏi đã xuất bản. Nhập và xuất bản bộ câu hỏi trước khi chuyển dữ liệu.");
  }
  await processRows(context, result, table, "Mã báo cáo", async (tx, row) => {
    const code = cell(row, "Mã báo cáo");
    if (!REPORT_CODE.test(code)) {
      reject("Mã báo cáo không đúng dạng ESG-YYYYMMDD-XXXX.");
    }
    const [existing] = await tx.select({ id: reports.id }).from(reports).where(eq(reports.code, code)).limit(1);
    if (existing !== undefined) {
      return "skipped";
    }
    const name = cell(row, "Doanh nghiệp");
    if (name === "") {
      reject("Thiếu tên doanh nghiệp.");
    }
    const industry = parseIndustry(cell(row, "Lĩnh vực"));
    const headcount = parseHeadcount(cell(row, "Quy mô nhân sự"));
    if (cell(row, "Lĩnh vực") !== "" && industry === null) {
      context.report.warnings.push(`${code}: lĩnh vực "${cell(row, "Lĩnh vực")}" không nhận ra, để trống.`);
    }
    if (cell(row, "Quy mô nhân sự") !== "" && headcount === null) {
      context.report.warnings.push(`${code}: quy mô "${cell(row, "Quy mô nhân sự")}" không nhận ra, để trống.`);
    }
    const period = parseReportPeriod(cell(row, "Kỳ báo cáo"));
    const year = Number(cell(row, "Năm báo cáo"));
    const created = parseSheetTime(cell(row, "Ngày tạo")) ?? context.now;

    let logoFileId: string | null = null;
    const logoLink = cell(row, "Link hồ sơ bảo mật");
    if (logoLink !== "") {
      const path = context.drive.find(logoLink, "");
      if (path === null) {
        if (!context.options.allowMissingFiles) {
          reject(`Không tìm thấy logo trong thư mục Drive: ${logoLink}`);
        }
        context.report.warnings.push(`${code}: bỏ qua logo không tìm thấy (${logoLink}).`);
      } else {
        logoFileId = (await storeFile(context, tx, path, "logo", null, null)).id;
      }
    }

    const ownerText = cell(row, "Email đã xác thực");
    const ownerEmail = parseEmail(ownerText);
    if (ownerText !== "" && ownerEmail === null) {
      context.report.warnings.push(`${code}: email xác thực không hợp lệ, bỏ qua chủ sở hữu.`);
    }
    const ownerId = ownerEmail === null ? null : await resolveUser(tx, ownerEmail, created);

    const [company] = await tx
      .insert(companies)
      .values({
        userId: ownerId,
        legalName: name,
        taxCode: blankToNull(cell(row, "Mã số thuế")),
        primarySector: industry?.sector ?? null,
        headcountTier: headcount,
        contactName: blankToNull(cell(row, "Người liên hệ")),
        contactEmail: parseEmail(cell(row, "Email")),
        contactPhone: blankToNull(cell(row, "Điện thoại")),
        logoFileId,
        industry: industry?.code ?? null,
        address: blankToNull(cell(row, "Địa chỉ")),
        reportPeriod: period,
        reportYear: Number.isInteger(year) && year > 0 ? year : null,
        reportScope: blankToNull(cell(row, "Phạm vi báo cáo")),
        advisoryNeed: blankToNull(cell(row, "Nhu cầu tư vấn")),
        assessmentNeed: blankToNull(cell(row, "Nhu cầu thẩm định")),
        createdAt: created,
        updatedAt: created,
      })
      .returning({ id: companies.id });
    if (company === undefined || bankId === null) {
      throw new Error("Không tạo được hồ sơ doanh nghiệp");
    }
    const granted = [
      { kind: "matching" as const, text: cell(row, "Đồng ý kết nối B2B") },
      { kind: "research" as const, text: cell(row, "Đồng ý tổng hợp dữ liệu") },
    ].filter((item) => parseConsent(item.text));
    if (granted.length > 0) {
      await tx.insert(consents).values(
        granted.map((item) => ({
          companyId: company.id,
          kind: item.kind,
          granted: true,
          grantedAt: created,
          textVersion: LEGACY_VERSION,
          formVersion: LEGACY_VERSION,
        })),
      );
    }
    await tx.insert(reports).values({
      code,
      companyId: company.id,
      ownerUserId: ownerId,
      bankVersionId: bankId,
      status: "draft",
      createdAt: created,
      updatedAt: created,
    });
    return "imported";
  });
}

function snapshotJson(rows: readonly SheetRow[]): Map<string, string> {
  const parts = new Map<string, { order: number; row: number; text: string }[]>();
  for (const row of rows) {
    const code = cell(row, "Mã lần xuất");
    const list = parts.get(code) ?? [];
    list.push({ order: Number(cell(row, "Phần")) || 0, row: row.rowNumber, text: cell(row, "Nội dung") });
    parts.set(code, list);
  }
  const joined = new Map<string, string>();
  for (const [code, list] of parts) {
    list.sort((a, b) => a.order - b.order || a.row - b.row);
    joined.set(code, list.map((part) => part.text).join(""));
  }
  return joined;
}

async function resolveUser(tx: Database, email: string, verifiedAt: Date): Promise<string> {
  await tx
    .insert(users)
    .values({ email, emailVerifiedAt: verifiedAt })
    .onConflictDoUpdate({
      target: users.email,
      set: { emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, ${verifiedAt.toISOString()}::timestamptz)` },
    });
  const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (user === undefined) {
    throw new Error("Không tạo được người dùng");
  }
  return user.id;
}

async function importExports(
  context: Context,
  exportsTable: SheetTable | undefined,
  snapshotsTable: SheetTable | undefined,
): Promise<void> {
  const result = startTab(context, TAB.exports, exportsTable);
  startTab(context, TAB.snapshots, snapshotsTable);
  const snapshots = snapshotJson(snapshotsTable?.rows ?? []);
  const cutoff = context.now.getTime() - RETENTION.unverifiedExportDays * 24 * 60 * 60 * 1000;
  let orphaned = 0;

  await processRows(context, result, exportsTable, "Mã lần xuất", async (tx, row) => {
    const exportCode = cell(row, "Mã lần xuất");
    const [existing] = await tx
      .select({ id: reportExports.id })
      .from(reportExports)
      .where(eq(reportExports.exportCode, exportCode))
      .limit(1);
    if (existing !== undefined) {
      return "skipped";
    }
    const reportCode = cell(row, "Mã báo cáo");
    const [report] = await tx
      .select({ id: reports.id, bankVersionId: reports.bankVersionId, companyId: reports.companyId, ownerUserId: reports.ownerUserId })
      .from(reports)
      .where(eq(reports.code, reportCode))
      .limit(1);
    if (report === undefined) {
      reject(`Không có hồ sơ cho mã báo cáo ${reportCode}.`);
    }
    const locale = parseLocale(cell(row, "Ngôn ngữ"));
    if (locale === null) {
      reject(`Ngôn ngữ không hợp lệ: "${cell(row, "Ngôn ngữ")}".`);
    }
    const status = parseExportStatus(cell(row, "Trạng thái"));
    if (status === null) {
      reject(`Trạng thái không hợp lệ: "${cell(row, "Trạng thái")}".`);
    }
    const brand = parseBrand(cell(row, "Giao diện")) ?? "default";
    const created = parseSheetTime(cell(row, "Thời gian"));
    if (created === null) {
      reject("Thời gian lần xuất không đọc được.");
    }

    const raw = snapshots.get(exportCode);
    if (raw === undefined || raw === "") {
      reject("Không có nội dung khảo sát (tab Nội dung khảo sát) cho lần xuất này.");
    }
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      reject("Nội dung khảo sát không phải JSON hợp lệ (có thể ghép ô bị hỏng).");
    }
    const snapshot = reportSnapshotSchema.safeParse(parsedJson);
    if (!snapshot.success) {
      reject(`Nội dung khảo sát không đúng cấu trúc: ${snapshot.error.issues[0]?.message ?? "không rõ"}.`);
    }

    const email = parseEmail(cell(row, "Email đã xác thực"));
    if (cell(row, "Email đã xác thực") !== "" && email === null) {
      context.report.warnings.push(`${exportCode}: email xác thực không hợp lệ, bỏ qua chủ sở hữu.`);
    }
    const ownerId = email === null ? null : await resolveUser(tx, email, created);

    const fileIds: Record<"pdf" | "docx", string | null> = { pdf: null, docx: null };
    const formats = [
      { key: "pdf" as const, kind: "export_pdf" as const, id: "Id file PDF", link: "Link file PDF", name: "Tên file PDF" },
      { key: "docx" as const, kind: "export_docx" as const, id: "Id file Word", link: "Link file Word", name: "Tên file Word" },
    ];
    for (const format of formats) {
      const driveId = cell(row, format.id) || cell(row, format.link);
      const fileName = cell(row, format.name);
      if (driveId === "" && fileName === "") {
        continue;
      }
      const path = context.drive.find(driveId, fileName);
      if (path === null) {
        if (!context.options.allowMissingFiles) {
          reject(`Không tìm thấy tệp ${format.key.toUpperCase()} trong thư mục Drive (${driveId || fileName}).`);
        }
        context.report.warnings.push(`${exportCode}: thiếu tệp ${format.key.toUpperCase()}, nhập không kèm tệp.`);
        continue;
      }
      fileIds[format.key] = (await storeFile(context, tx, path, format.kind, fileName || null, ownerId)).id;
    }

    await tx.insert(reportExports).values({
      exportCode,
      reportId: report.id,
      bankVersionId: report.bankVersionId,
      snapshot: snapshot.data as unknown as Record<string, unknown>,
      pdfFileId: fileIds.pdf,
      docxFileId: fileIds.docx,
      locale,
      brand,
      status,
      createdAt: created,
    });
    await tx
      .update(reports)
      .set({
        status: "exported",
        lastExportAt: sql`greatest(coalesce(${reports.lastExportAt}, ${created.toISOString()}::timestamptz), ${created.toISOString()}::timestamptz)`,
        ...(ownerId !== null && report.ownerUserId === null ? { ownerUserId: ownerId } : {}),
      })
      .where(eq(reports.id, report.id));
    if (ownerId !== null) {
      await tx
        .update(companies)
        .set({ userId: ownerId })
        .where(and(eq(companies.id, report.companyId), sql`${companies.userId} is null`));
    }
    if (ownerId === null && created.getTime() < cutoff) {
      orphaned += 1;
    }
    return "imported";
  });

  if (orphaned > 0) {
    context.report.warnings.push(
      `${orphaned} lần xuất không có email xác thực và đã quá ${RETENTION.unverifiedExportDays} ngày: việc nền dọn dẹp sẽ xóa chúng trong vòng 1 giờ nếu để JOBS_ENABLED=true. Tắt việc nền trước khi chạy thật và xem lại các bản này.`,
    );
  }
}

async function importInquiries(context: Context, table: SheetTable | undefined): Promise<void> {
  const result = startTab(context, TAB.inquiries, table);
  await processRows(context, result, table, "Mã yêu cầu", async (tx, row) => {
    const code = cell(row, "Mã yêu cầu");
    const [existing] = await tx.select({ id: inquiries.id }).from(inquiries).where(eq(inquiries.code, code)).limit(1);
    if (existing !== undefined) {
      return "skipped";
    }
    const kind = parseInquiryKind(cell(row, "Loại yêu cầu"));
    if (kind === null) {
      reject(`Loại yêu cầu không hợp lệ: "${cell(row, "Loại yêu cầu")}".`);
    }
    const name = cell(row, "Tên doanh nghiệp");
    if (name === "") {
      reject("Thiếu tên doanh nghiệp.");
    }
    const email = parseEmail(cell(row, "Email"));
    const phone = blankToNull(cell(row, "Số điện thoại"));
    if (email === null && phone === null) {
      reject("Thiếu cả email hợp lệ và số điện thoại.");
    }
    const sent = parseSheetTime(cell(row, "Thời gian gửi")) ?? context.now;
    const consent = parseContactConsent(cell(row, "Đồng ý liên hệ"));
    const status = parseInquiryStatus(cell(row, "Trạng thái xử lý"));
    const priority = parseInquiryPriority(cell(row, "Mức ưu tiên"));
    if (status === null && cell(row, "Trạng thái xử lý") !== "") {
      context.report.warnings.push(`${code}: trạng thái "${cell(row, "Trạng thái xử lý")}" không nhận ra, đặt "Mới tiếp nhận".`);
    }
    await tx.insert(inquiries).values({
      code,
      kind,
      status: status ?? "new",
      priority: priority ?? "normal",
      source: blankToNull(cell(row, "Nguồn gửi"))?.toLowerCase() ?? "website",
      formVersion: blankToNull(cell(row, "Phiên bản form")),
      companyName: name,
      headcountTier: parseHeadcount(cell(row, "Quy mô nhân sự")),
      sector: parseIndustry(cell(row, "Ngành nghề"))?.sector ?? null,
      contactPhone: phone,
      contactEmail: email,
      message: blankToNull(cell(row, "Thông tin / nhu cầu")),
      contactConsent: consent,
      contactConsentAt: consent === "unconfirmed" ? null : (parseSheetTime(cell(row, "Thời điểm đồng ý")) ?? sent),
      createdAt: sent,
      updatedAt: sent,
    });
    return "imported";
  });
}

async function importFeedback(context: Context, table: SheetTable | undefined): Promise<void> {
  const result = startTab(context, TAB.feedback, table);
  await processRows(context, result, table, "Mã góp ý", async (tx, row) => {
    const code = cell(row, "Mã góp ý");
    const [existing] = await tx.select({ id: feedbacks.id }).from(feedbacks).where(eq(feedbacks.code, code)).limit(1);
    if (existing !== undefined) {
      return "skipped";
    }
    const comment = blankToNull(cell(row, "Ý kiến"));
    const email = parseEmail(cell(row, "Email"));
    if (comment === null && email === null) {
      reject("Không có ý kiến và không có email.");
    }
    const sent = parseSheetTime(cell(row, "Thời gian gửi")) ?? context.now;
    const inviteFlag = cell(row, "Đã gửi email mời góp ý");
    const invited = inviteFlag === "" ? null : (parseSheetTime(inviteFlag) ?? (parseConsent(inviteFlag) ? sent : null));
    await tx.insert(feedbacks).values({
      code,
      kind: "direct",
      email,
      source: blankToNull(cell(row, "Nguồn gửi"))?.toLowerCase() ?? "website",
      inviteSentAt: invited,
      submittedAt: sent,
      comment,
      formVersion: blankToNull(cell(row, "Phiên bản form")),
      createdAt: sent,
      updatedAt: sent,
    });
    return "imported";
  });
}

async function importStats(context: Context, table: SheetTable | undefined): Promise<void> {
  const result = startTab(context, TAB.stats, table);
  if (table === undefined || table.rows.length === 0) {
    return;
  }
  const [existing] = await context.tx.select({ id: achievementStats.id }).from(achievementStats).limit(1);
  if (existing !== undefined) {
    result.skipped = table.rows.length;
    context.report.warnings.push("Số liệu thành tựu đã có trong database, giữ nguyên bản hiện tại.");
    return;
  }
  const ordered = [...table.rows].sort((a, b) => (Number(cell(a, "Thứ tự")) || 0) - (Number(cell(b, "Thứ tự")) || 0));
  const items: { value: string; label: string }[] = [];
  for (const row of ordered) {
    const parsed = statItemSchema.safeParse({ value: cell(row, "Giá trị"), label: cell(row, "Nhãn") });
    if (!parsed.success) {
      result.rejected += 1;
      context.report.rejects.push({
        tab: TAB.stats,
        row: row.rowNumber,
        key: cell(row, "Nhãn"),
        reason: parsed.error.issues[0]?.message ?? "Số liệu không hợp lệ.",
      });
      continue;
    }
    items.push(parsed.data);
  }
  if (items.length > 8) {
    context.report.warnings.push(`Số liệu thành tựu có ${items.length} dòng, chỉ giữ 8 dòng đầu.`);
    items.length = 8;
  }
  if (items.length > 0) {
    await context.tx.insert(achievementStats).values(items.map((item, index) => ({ value: item.value, label: item.label, position: index })));
    result.imported = items.length;
  }
}

async function importTranslations(context: Context, table: SheetTable | undefined): Promise<void> {
  const result = startTab(context, TAB.translations, table);
  await processRows(context, result, table, "Mã băm", async (tx, row) => {
    const hash = cell(row, "Mã băm");
    const source = cell(row, "Chữ gốc (vi)");
    if (!HASH_FORMAT.test(hash)) {
      reject("Mã băm không đúng dạng 16 ký tự hex.");
    }
    if (source === "") {
      reject("Thiếu chữ gốc tiếng Việt.");
    }
    if (hashText(source) !== hash) {
      context.report.warnings.push(`Bản dịch ${hash}: mã băm không khớp chữ gốc hiện tại (vẫn giữ nguyên mã băm cũ).`);
    }
    const updated = parseSheetTime(cell(row, "Cập nhật lúc")) ?? context.now;
    let written = 0;
    for (const locale of ["en", "fr", "zh"] as const) {
      const auto = blankToNull(cell(row, locale));
      const manual = blankToNull(cell(row, `${locale} (sửa tay)`));
      if (auto === null && manual === null) {
        continue;
      }
      const inserted = await tx
        .insert(translations)
        .values({ sourceHash: hash, locale, sourceText: source, autoText: auto, manualText: manual, createdAt: updated, updatedAt: updated })
        .onConflictDoNothing()
        .returning({ hash: translations.sourceHash });
      written += inserted.length;
    }
    return written > 0 ? "imported" : "skipped";
  });
}

const GOOGLE_IMAGE_HOST = /^https:\/\/(lh\d+\.googleusercontent\.com|drive\.google\.com)\//;

const DOWNLOAD_TIMEOUT_MS = 30_000;

async function downloadImage(url: string, limit: number): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!response.ok) {
    reject(`Không tải được ảnh (${response.status}): ${url}`);
  }
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) {
    reject(`Ảnh vượt giới hạn ${Math.round(limit / 1024 / 1024)} MB: ${url}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function localizeImage(
  context: Context,
  tx: Database,
  url: string,
  label: string,
  fileIds: Set<string>,
): Promise<string> {
  if (!GOOGLE_IMAGE_HOST.test(url)) {
    return url;
  }
  const driveId = extractDriveId(url);
  const path = driveId === null ? null : context.drive.find(driveId, "");
  let stored: StoredFileRef;
  if (path !== null) {
    stored = await storeFile(context, tx, path, "post_image", basename(path), null);
  } else if (context.options.downloadImages === true) {
    try {
      const buffer = await downloadImage(url, FILE_RULES.post_image.maxBytes);
      stored = await storeBuffer(context, tx, buffer, url, "post_image", driveId, null);
    } catch (error) {
      const reason = error instanceof RowRejected ? error.message : errorText(error);
      context.report.warnings.push(`${label}: không tải được ảnh, giữ liên kết Google (${reason}).`);
      return url;
    }
  } else {
    context.report.warnings.push(`${label}: không thấy ảnh trong thư mục Drive, giữ liên kết Google (${url}); ảnh sẽ mất khi ngừng chia sẻ Drive.`);
    return url;
  }
  if (stored.id === null) {
    return url;
  }
  fileIds.add(stored.id);
  return postImagePath(stored.id);
}

async function localizeBodyImages(
  context: Context,
  tx: Database,
  node: unknown,
  label: string,
  fileIds: Set<string>,
): Promise<void> {
  if (Array.isArray(node)) {
    for (const item of node) {
      await localizeBodyImages(context, tx, item, label, fileIds);
    }
    return;
  }
  if (typeof node !== "object" || node === null) {
    return;
  }
  const record = node as Record<string, unknown>;
  const attrs = record["attrs"];
  if (record["type"] === "image" && typeof attrs === "object" && attrs !== null) {
    const target = attrs as Record<string, unknown>;
    if (typeof target["src"] === "string") {
      target["src"] = await localizeImage(context, tx, target["src"], label, fileIds);
    }
  }
  await localizeBodyImages(context, tx, record["content"], label, fileIds);
}

async function importPosts(context: Context, table: SheetTable | undefined): Promise<void> {
  const result = startTab(context, TAB.posts, table);
  await processRows(context, result, table, "Mã bài", async (tx, row) => {
    const code = cell(row, "Mã bài");
    if (code === "") {
      reject("Thiếu mã bài.");
    }
    const [existing] = await tx.select({ id: posts.id }).from(posts).where(eq(posts.legacyCode, code)).limit(1);
    if (existing !== undefined) {
      return "skipped";
    }
    const status = parsePostStatus(cell(row, "Trạng thái"));
    if (status === null) {
      reject(`Trạng thái "${cell(row, "Trạng thái")}" không nhận ra.`);
    }
    let body: unknown;
    try {
      body = JSON.parse(cell(row, "Nội dung (JSON)"));
    } catch {
      reject("Nội dung bài không phải JSON hợp lệ.");
    }
    const publishedText = cell(row, "Ngày đăng");
    const publishedAt = /^\d{4}-\d{2}-\d{2}$/.test(publishedText)
      ? publishedText
      : formatPublishDate(parseSheetTime(publishedText) ?? context.now);
    const parsed = postInputSchema.safeParse({
      section: cell(row, "Mục"),
      slug: cell(row, "Slug"),
      category: cell(row, "Chuyên mục"),
      title: cell(row, "Tiêu đề"),
      summary: cell(row, "Tóm tắt"),
      coverUrl: cell(row, "Ảnh bìa"),
      author: cell(row, "Tác giả"),
      readMinutes: Number(cell(row, "Phút đọc")),
      publishedAt,
      featured: parseYes(cell(row, "Nổi bật")),
      popular: parseYes(cell(row, "Đọc nhiều")),
      spotlight: parseYes(cell(row, "Chuyên đề")),
      status,
      body,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      reject(`${issue?.path.join(".") ?? "bài viết"}: ${issue?.message ?? "không hợp lệ"}`);
    }
    const input = parsed.data;
    const publishDate = parsePublishDate(input.publishedAt);
    if (publishDate === null) {
      reject("Ngày đăng không hợp lệ.");
    }
    const fileIds = new Set<string>();
    const label = `${code}`;
    const coverUrl = input.coverUrl === "" ? "" : await localizeImage(context, tx, input.coverUrl, label, fileIds);
    const coverFileId = fileIds.size > 0 ? [...fileIds][0] ?? null : null;
    const bodyDoc = structuredClone(input.body) as unknown as Record<string, unknown>;
    await localizeBodyImages(context, tx, bodyDoc, label, fileIds);
    const likes = Number(cell(row, "Lượt tim"));
    const updated = parseSheetTime(cell(row, "Cập nhật lúc")) ?? publishDate;
    const [inserted] = await tx
      .insert(posts)
      .values({
        slug: input.slug,
        locale: "vi",
        section: input.section,
        categoryId: await ensurePostCategory(tx, input.section, input.category),
        authorName: input.author,
        readMinutes: input.readMinutes,
        featured: input.featured,
        popular: input.popular,
        spotlight: input.spotlight,
        likeBase: Number.isInteger(likes) && likes > 0 ? likes : 0,
        legacyCode: code,
        title: input.title,
        excerpt: input.summary,
        body: bodyDoc,
        coverFileId,
        coverUrl: coverFileId !== null || coverUrl === "" ? null : coverUrl,
        status: input.status,
        publishedAt: publishDate,
        createdAt: updated,
        updatedAt: updated,
      })
      .returning({ id: posts.id });
    if (inserted === undefined) {
      throw new Error("Không tạo được bài viết");
    }
    if (fileIds.size > 0) {
      await tx.insert(postFiles).values([...fileIds].map((fileId) => ({ postId: inserted.id, fileId })));
    }
    return "imported";
  });
}

export async function migrateSheet(db: Database, options: MigrateOptions): Promise<MigrationReport> {
  const workbook = await readWorkbook(options.workbookPath, TAB_REQUESTS);
  const drive = await DriveIndex.build(options.driveDir);
  const report: MigrationReport = {
    dryRun: options.dryRun,
    tabs: [],
    rejects: [],
    warnings: [],
    filesStored: 0,
    fileBytes: 0,
  };
  for (const tab of workbook.missingTabs) {
    report.warnings.push(`Không thấy tab "${tab}" trong file Excel, bỏ qua.`);
  }
  for (const tab of workbook.missingKeys) {
    report.warnings.push(`Tab "${tab}" không có dòng tiêu đề đúng, bỏ qua.`);
  }

  const writtenKeys: string[] = [];
  const now = options.now ?? new Date();
  const ROLLBACK = Symbol("rollback");
  try {
    await db.transaction(async (tx) => {
      const context: Context = { tx: tx as unknown as Database, options, report, drive, writtenKeys, now };
      await importCompanies(context, workbook.tables.get(TAB.companies));
      await importExports(context, workbook.tables.get(TAB.exports), workbook.tables.get(TAB.snapshots));
      await importInquiries(context, workbook.tables.get(TAB.inquiries));
      await importFeedback(context, workbook.tables.get(TAB.feedback));
      await importPosts(context, workbook.tables.get(TAB.posts));
      await importStats(context, workbook.tables.get(TAB.stats));
      await importTranslations(context, workbook.tables.get(TAB.translations));
      if (options.dryRun) {
        throw ROLLBACK;
      }
    });
  } catch (error) {
    if (error !== ROLLBACK) {
      for (const key of writtenKeys) {
        await options.storage?.remove(key).catch(() => undefined);
      }
      throw error;
    }
  }
  return report;
}
