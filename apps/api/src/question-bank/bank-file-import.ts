import type { BankChanges, BankFileFormat, BankImportResult } from "@esg/shared/node";
import { desc } from "drizzle-orm";

import { questionBanks } from "../database/schema/index.js";
import { assembleSimpleBank } from "./assemble-simple-bank.js";
import { compareBanks } from "./bank-check.js";
import { nextVersion, today } from "./bank-defaults.js";
import { loadStoredBank, toParsedBank, type BankReader, type StoredBank } from "./bank-records.js";
import { guideRequest, readSimpleSheet } from "./parse-simple-bank.js";
import { parseQuestionBank, readerRequests } from "./parse-question-bank.js";
import { BANK_TABS, LOGIC_TAB_NAME } from "./question-bank.constants.js";
import type { ImportIssue, ParsedBank } from "./question-bank.types.js";
import { GUIDE_TAB_NAME, headerOf, SIMPLE_CONTENT_TABS } from "./simple-format.js";
import { hasErrors, validateQuestionBank } from "./validate-question-bank.js";
import { readWorkbookTables, type WorkbookTables } from "./xlsx-tables.js";

const TECHNICAL_TEXT_HEADER = "Câu hỏi hiển thị";

const UNKNOWN_FILE_MESSAGE =
  "File không đúng mẫu bộ câu hỏi. Hãy bấm “Tải file mẫu trống” hoặc “Tải bộ câu hỏi đang dùng”, điền vào file đó rồi chọn lại.";

export interface ImportContext {
  readonly version?: string;
  readonly reviewer: string;
}

export interface PreparedImport {
  readonly bank: ParsedBank | null;
  readonly result: BankImportResult;
}

export function readImportFile(buffer: Buffer): Promise<WorkbookTables> {
  return readWorkbookTables(buffer, [...readerRequests(), guideRequest()]);
}

export function detectFormat(workbook: WorkbookTables): BankFileFormat | null {
  if (workbook.tables.has(LOGIC_TAB_NAME) || workbook.missingHeaders.includes(LOGIC_TAB_NAME)) {
    return "technical";
  }
  const content = BANK_TABS.flatMap((tab) => workbook.tables.get(tab.tabName) ?? []);
  if (content.some((table) => table.headers.includes(TECHNICAL_TEXT_HEADER))) {
    return "technical";
  }
  if (content.some((table) => table.headers.includes(headerOf("text")))) {
    return "simple";
  }
  return workbook.missingHeaders.some((name) => SIMPLE_CONTENT_TABS.includes(name)) ? "simple" : null;
}

function noChanges(): BankChanges {
  return { comparedTo: null, added: [], removed: [], changed: [] };
}

function emptyResult(issues: ImportIssue[]): BankImportResult {
  return {
    ok: false,
    imported: false,
    format: null,
    changes: noChanges(),
    issues,
    version: null,
    questions: 0,
    groups: 0,
    replacesDraft: false,
    bankId: null,
  };
}

interface BankRow {
  readonly id: string;
  readonly version: string;
  readonly status: string;
}

async function loadInOrder(
  db: BankReader,
  banks: readonly (BankRow | undefined)[],
): Promise<Map<string, StoredBank>> {
  const stored = new Map<string, StoredBank>();
  for (const bank of banks) {
    if (bank !== undefined && !stored.has(bank.id)) {
      stored.set(bank.id, await loadStoredBank(db, bank.id));
    }
  }
  return stored;
}

export async function prepareImport(
  db: BankReader,
  workbook: WorkbookTables,
  context: ImportContext,
): Promise<PreparedImport> {
  const format = detectFormat(workbook);
  if (format === null) {
    return {
      bank: null,
      result: emptyResult([
        { severity: "error", tab: "", row: null, code: null, message: UNKNOWN_FILE_MESSAGE },
      ]),
    };
  }

  const banks = await db
    .select({ id: questionBanks.id, version: questionBanks.version, status: questionBanks.status })
    .from(questionBanks)
    .orderBy(desc(questionBanks.updatedAt), desc(questionBanks.createdAt));
  const published = banks.find((bank) => bank.status === "published");

  let bank: ParsedBank;
  let issues: ImportIssue[];
  if (format === "technical") {
    const technical: WorkbookTables = {
      tables: workbook.tables,
      missingTabs: workbook.missingTabs.filter((name) => name !== GUIDE_TAB_NAME),
      missingHeaders: workbook.missingHeaders.filter((name) => name !== GUIDE_TAB_NAME),
    };
    bank = parseQuestionBank(
      technical,
      context.version === undefined ? {} : { version: context.version },
    );
    issues = validateQuestionBank(bank);
  } else {
    const sheet = readSimpleSheet(workbook);
    const drafts = banks.filter((item) => item.status === "draft");
    const origin = banks.find((item) => item.version === sheet.sourceVersion);
    const version =
      context.version ??
      (drafts.find((item) => item.id === origin?.id) ?? drafts[0])?.version ??
      nextVersion(
        (published ?? banks[0])?.version ?? "0.0",
        new Set(banks.map((item) => item.version)),
      );
    const target = drafts.find((item) => item.version === version);
    const priority = [target, origin, published, ...banks];
    const stored = await loadInOrder(db, priority);
    const known = priority.flatMap((item) => {
      const own = item === undefined ? undefined : stored.get(item.id);
      return item === undefined || own === undefined ? [] : toParsedBank(item.version, own).questions;
    });
    bank = assembleSimpleBank(sheet, { version, known, reviewer: context.reviewer, today: today() });
    issues = validateQuestionBank(bank, { requireApproved: false });
  }

  const { version } = bank;
  const existing = banks.find((item) => item.version === version);
  if (existing !== undefined && existing.status !== "draft") {
    issues.push({
      severity: "error",
      tab: "",
      row: null,
      code: null,
      message: `Phiên bản ${existing.version} đã xuất bản hoặc lưu trữ nên không ghi đè được. Hãy nhập số phiên bản khác.`,
    });
  }
  const ok = !hasErrors(issues) && version !== null;

  let changes = noChanges();
  const compared = existing?.status === "draft" ? existing : published;
  if (ok && compared !== undefined) {
    const previous = await loadStoredBank(db, compared.id);
    changes = compareBanks(
      compared.version,
      previous.questions,
      bank.questions.map((question) => ({
        ...question,
        topic: question.topic === "" ? null : question.topic,
      })),
    );
  }

  return {
    bank,
    result: {
      ok,
      imported: false,
      format,
      changes,
      issues,
      version,
      questions: bank.questions.length,
      groups: bank.groups.length,
      replacesDraft: existing?.status === "draft",
      bankId: null,
    },
  };
}
