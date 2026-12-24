import type {
  BankCheckResult,
  BankDetail,
  BankFileFormat,
  BankImportResult,
  BankSummary,
} from "@esg/shared/node";
import { Inject, Injectable } from "@nestjs/common";
import { eq, sql } from "drizzle-orm";

import type { AdminIdentity } from "../admin/admin.types.js";
import { AuditService } from "../audit/audit.service.js";
import { AppError } from "../common/app-error.js";
import { isUniqueViolation } from "../common/db-errors.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import { questionBanks, questionGroups, questionTexts, questions } from "../database/schema/index.js";
import type { TableFile } from "../table-export/table-export.js";
import type { CreateBankInput, ImportBankInput, UpdateBankInput } from "./bank-admin.schemas.js";
import { checkStoredBank, compareBanks } from "./bank-check.js";
import { nextVersion } from "./bank-defaults.js";
import { writeBankWorkbook } from "./bank-export.js";
import { prepareImport, readImportFile } from "./bank-file-import.js";
import { writeRoutes } from "./question-routes.js";
import { loadStoredBank, toParsedBank, type BankReader } from "./bank-records.js";
import { BANK_NOT_FOUND, bankDetail, bankSummaries } from "./bank-view.js";
import { QuestionBankImporter } from "./question-bank-importer.js";
import { TEMPLATE_FILE_NAME } from "./simple-format.js";
import { writeSimpleWorkbook } from "./simple-export.js";
import { hasErrors } from "./validate-question-bank.js";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const INSERT_CHUNK = 500;

function omit<T extends object, K extends keyof T>(value: T, keys: readonly K[]): Omit<T, K> {
  const copy = { ...value };
  for (const key of keys) {
    delete copy[key];
  }
  return copy;
}

function chunks<T>(list: readonly T[]): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < list.length; start += INSERT_CHUNK) {
    result.push(list.slice(start, start + INSERT_CHUNK));
  }
  return result;
}

@Injectable()
export class BankAdminService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(): Promise<{ banks: BankSummary[] }> {
    return { banks: await bankSummaries(this.db) };
  }

  detail(bankId: string): Promise<BankDetail> {
    return bankDetail(this.db, bankId);
  }

  async createDraft(input: CreateBankInput, admin: AdminIdentity, ip: string): Promise<BankDetail> {
    const bankId = await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('question-bank:import'))`);
      const banks = await tx
        .select({ id: questionBanks.id, version: questionBanks.version, status: questionBanks.status })
        .from(questionBanks);
      const source =
        input.fromId === undefined
          ? banks.find((bank) => bank.status === "published")
          : banks.find((bank) => bank.id === input.fromId);
      if (source === undefined) {
        throw new AppError(
          input.fromId === undefined ? 409 : 404,
          "bank_not_found",
          input.fromId === undefined
            ? "Chưa có phiên bản đang xuất bản. Hãy chọn một phiên bản để nhân bản hoặc nhập file Excel."
            : BANK_NOT_FOUND,
        );
      }
      const used = new Set(banks.map((bank) => bank.version));
      const version = input.version ?? nextVersion(source.version, used);
      if (used.has(version)) {
        throw new AppError(409, "version_taken", `Số phiên bản ${version} đã tồn tại.`);
      }
      const [created] = await tx
        .insert(questionBanks)
        .values({ version, status: "draft", note: input.note ?? null })
        .returning({ id: questionBanks.id });
      if (created === undefined) {
        throw new Error("Không tạo được phiên bản bộ câu hỏi.");
      }

      const stored = await loadStoredBank(tx, source.id);
      const groupIds = new Map<string, string>();
      for (const group of stored.groups) {
        const [copy] = await tx
          .insert(questionGroups)
          .values({
            bankId: created.id,
            code: group.code,
            title: group.title,
            position: group.position,
            track: group.track,
          })
          .returning({ id: questionGroups.id });
        groupIds.set(group.id, copy?.id as string);
      }
      const questionIds = new Map<string, string>();
      for (const part of chunks(stored.questions)) {
        const copies = await tx
          .insert(questions)
          .values(
            part.map((question) => ({
              ...omit(question, ["id", "createdAt", "updatedAt", "route"]),
              bankId: created.id,
              groupId: groupIds.get(question.groupId) as string,
            })),
          )
          .returning({ id: questions.id, code: questions.code });
        for (const copy of copies) {
          questionIds.set(copy.code, copy.id);
        }
        await writeRoutes(
          tx,
          part.flatMap((question) => {
            const id = questionIds.get(question.code);
            return id === undefined ? [] : [{ questionId: id, route: question.route }];
          }),
        );
      }
      const texts = await tx
        .select({
          code: questions.code,
          locale: questionTexts.locale,
          text: questionTexts.text,
          guidance: questionTexts.guidance,
        })
        .from(questionTexts)
        .innerJoin(questions, eq(questions.id, questionTexts.questionId))
        .where(eq(questions.bankId, source.id));
      for (const part of chunks(texts)) {
        await tx.insert(questionTexts).values(
          part.map(({ code, ...text }) => ({ ...text, questionId: questionIds.get(code) as string })),
        );
      }
      await this.record(tx, "question_bank.create", created.id, admin, ip, {
        version,
        from: source.version,
      });
      return created.id;
    });
    return bankDetail(this.db, bankId);
  }

  async importFile(
    buffer: Buffer,
    input: ImportBankInput,
    admin: AdminIdentity,
    ip: string,
  ): Promise<BankImportResult> {
    let workbook: Awaited<ReturnType<typeof readImportFile>>;
    try {
      workbook = await readImportFile(buffer);
    } catch {
      throw new AppError(400, "invalid_file", "Không đọc được file. Hãy chọn đúng file Excel (.xlsx).");
    }
    const context = {
      reviewer: admin.name,
      ...(input.version === undefined ? {} : { version: input.version }),
    };
    if (input.dryRun) {
      return (await prepareImport(this.db, workbook, context)).result;
    }
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('question-bank:import'))`);
      await tx.select({ id: questionBanks.id }).from(questionBanks).for("update");
      const { bank, result } = await prepareImport(tx, workbook, context);
      if (!result.ok || bank === null || result.version === null) {
        return result;
      }
      const summary = await new QuestionBankImporter(tx).importBank(bank, {
        version: result.version,
        publish: false,
        ...(input.note === undefined ? {} : { note: input.note }),
      });
      await this.record(tx, "question_bank.import", summary.bankId, admin, ip, {
        version: result.version,
        questions: summary.questions,
        format: result.format,
      });
      return { ...result, imported: true, bankId: summary.bankId };
    });
  }

  async templateFile(): Promise<TableFile> {
    return {
      buffer: await writeSimpleWorkbook(null),
      contentType: XLSX_TYPE,
      fileName: TEMPLATE_FILE_NAME,
    };
  }

  async exportFile(
    bankId: string,
    format: BankFileFormat,
    admin: AdminIdentity,
  ): Promise<TableFile> {
    const technical = format === "technical";
    if (technical && admin.role !== "admin") {
      throw new AppError(403, "forbidden", "Chỉ quản trị viên tải được file kỹ thuật.");
    }
    const bank = await this.find(this.db, bankId);
    const content = toParsedBank(bank.version, await loadStoredBank(this.db, bankId));
    return {
      buffer: await (technical ? writeBankWorkbook(content) : writeSimpleWorkbook(content)),
      contentType: XLSX_TYPE,
      fileName: `bo-cau-hoi-${bank.version}${technical ? "-ky-thuat" : ""}.xlsx`,
    };
  }

  async update(
    bankId: string,
    input: UpdateBankInput,
    admin: AdminIdentity,
    ip: string,
  ): Promise<BankDetail> {
    try {
      await this.db.transaction(async (tx) => {
        const bank = await this.find(tx, bankId);
        if (bank.status !== "draft") {
          throw new AppError(409, "bank_locked", "Chỉ sửa được bản nháp.");
        }
        await tx
          .update(questionBanks)
          .set({ ...input, updatedAt: sql`now()` })
          .where(eq(questionBanks.id, bankId));
        await this.record(tx, "question_bank.update", bankId, admin, ip, { ...input });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(409, "version_taken", `Số phiên bản ${input.version ?? ""} đã tồn tại.`);
      }
      throw error;
    }
    return bankDetail(this.db, bankId);
  }

  async remove(bankId: string, admin: AdminIdentity, ip: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('question-bank:import'))`);
      const bank = await this.find(tx, bankId);
      if (bank.status !== "draft") {
        throw new AppError(409, "bank_locked", "Chỉ xóa được bản nháp.");
      }
      await tx.delete(questionBanks).where(eq(questionBanks.id, bankId));
      await this.record(tx, "question_bank.delete", bankId, admin, ip, { version: bank.version });
    });
  }

  async check(bankId: string): Promise<BankCheckResult> {
    return this.checkWith(this.db, bankId);
  }

  async publish(bankId: string, admin: AdminIdentity, ip: string): Promise<BankDetail> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('question-bank:import'))`);
      const bank = await this.find(tx, bankId);
      if (bank.status === "published") {
        throw new AppError(409, "already_published", "Phiên bản này đang được xuất bản.");
      }
      const result = await this.checkWith(tx, bankId);
      if (!result.ok) {
        const total = result.issues.filter((issue) => issue.severity === "error").length;
        throw new AppError(400, "bank_invalid", `Còn ${total} lỗi cần sửa trước khi xuất bản.`);
      }
      await tx
        .update(questionBanks)
        .set({ status: "archived", updatedAt: sql`now()` })
        .where(eq(questionBanks.status, "published"));
      await tx
        .update(questionBanks)
        .set({ status: "published", publishedAt: sql`now()`, updatedAt: sql`now()` })
        .where(eq(questionBanks.id, bankId));
      await this.record(tx, "question_bank.publish", bankId, admin, ip, {
        version: bank.version,
        previous: result.changes.comparedTo,
      });
    });
    return bankDetail(this.db, bankId);
  }

  private async checkWith(db: BankReader, bankId: string): Promise<BankCheckResult> {
    const bank = await this.find(db, bankId);
    const stored = await loadStoredBank(db, bankId);
    const issues = checkStoredBank(bank.version, stored);
    const [published] = await db
      .select({ id: questionBanks.id, version: questionBanks.version })
      .from(questionBanks)
      .where(eq(questionBanks.status, "published"));
    const previous =
      published === undefined || published.id === bankId
        ? null
        : await loadStoredBank(db, published.id);
    return {
      ok: !hasErrors(issues),
      issues,
      changes: compareBanks(
        previous === null ? null : (published?.version ?? null),
        previous?.questions ?? [],
        stored.questions,
      ),
    };
  }

  private async find(
    db: BankReader,
    bankId: string,
  ): Promise<{ version: string; status: string }> {
    const [bank] = await db
      .select({ version: questionBanks.version, status: questionBanks.status })
      .from(questionBanks)
      .where(eq(questionBanks.id, bankId));
    if (bank === undefined) {
      throw new AppError(404, "bank_not_found", BANK_NOT_FOUND);
    }
    return bank;
  }

  private record(
    executor: Pick<Database, "insert">,
    action: string,
    bankId: string,
    admin: AdminIdentity,
    ip: string,
    meta: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record(
      {
        actorType: "admin",
        actorId: admin.adminId,
        action,
        entity: "question_bank",
        entityId: bankId,
        meta,
        ip,
      },
      executor,
    );
  }
}
