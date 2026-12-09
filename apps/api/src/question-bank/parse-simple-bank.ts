import { BANK_REVIEW_LABELS, BANK_REVIEW_STATUSES } from "@esg/shared/node";

import {
  QUESTION_PILLARS,
  type QuestionPillar,
  type QuestionReviewStatus,
  type QuestionTier,
} from "../database/schema/index.js";
import {
  BANK_TABS,
  EXTENDED_LABEL,
  OPTIONAL_LABEL,
  QUESTION_CODE_PATTERN,
  type BankTab,
} from "./question-bank.constants.js";
import { codePrefix } from "./bank-layout.js";
import type { ImportIssue } from "./question-bank.types.js";
import { normalizeSheetDate } from "./sheet-date.js";
import {
  columnsFor,
  GUIDE_TAB_NAME,
  inputTypeLabel,
  inputTypesFor,
  PILLAR_CHOICES,
  REQUIRED_CHOICES,
  REVIEW_CHOICES,
  SOURCE_VERSION_LABEL,
  TIER_CHOICES,
  type SimpleColumnKey,
} from "./simple-format.js";
import type { SheetRow, WorkbookTables } from "./xlsx-tables.js";

export interface SimpleRow {
  readonly tab: BankTab;
  readonly rowNumber: number;
  readonly code: string;
  readonly pillar: QuestionPillar | null;
  readonly topic: string;
  readonly text: string;
  readonly guidance: string | null;
  readonly evidenceHint: string | null;
  readonly improvementHint: string | null;
  readonly inputType: string;
  readonly unit: string | null;
  readonly required: boolean;
  readonly declarationLevel: QuestionTier;
  readonly reviewStatus: QuestionReviewStatus;
  readonly reviewNote: string | null;
  readonly reviewedBy: string | null;
  readonly reviewedOn: string | null;
}

export interface SimpleSheet {
  readonly sourceVersion: string | null;
  readonly rows: readonly SimpleRow[];
  readonly issues: ImportIssue[];
}

export function guideRequest() {
  return { tabName: GUIDE_TAB_NAME, firstHeader: SOURCE_VERSION_LABEL };
}

export function fold(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

function matchChoice<T>(raw: string, options: ReadonlyArray<readonly [T, readonly string[]]>): T | undefined {
  const wanted = fold(raw);
  return options.find(([, names]) => names.some((name) => fold(name) === wanted))?.[0];
}

function quoted(values: readonly string[]): string {
  return values.map((value) => `"${value}"`).join(", ");
}

export function readSimpleSheet(workbook: WorkbookTables): SimpleSheet {
  const issues: ImportIssue[] = [];
  const rows: SimpleRow[] = [];
  const seen = new Map<string, string>();
  for (const tab of BANK_TABS) {
    const table = workbook.tables.get(tab.tabName);
    if (table === undefined) {
      const message = workbook.missingHeaders.includes(tab.tabName)
        ? `Không tìm thấy dòng tiêu đề. Cột đầu tiên phải tên là "Mã câu".`
        : "Thiếu tab này. Không xóa hoặc đổi tên tab trong file.";
      issues.push({ severity: "error", tab: tab.tabName, row: null, code: null, message });
      continue;
    }
    const columns = columnsFor(tab.track);
    const missing = columns.filter((item) => !table.headers.includes(item.header));
    if (missing.length > 0) {
      issues.push({
        severity: "error",
        tab: tab.tabName,
        row: null,
        code: null,
        message: `Thiếu cột ${quoted(missing.map((item) => item.header))}. Không xóa hoặc đổi tên cột.`,
      });
      continue;
    }
    for (const row of table.rows) {
      if (columns.every((item) => (row.cells[item.header] ?? "") === "")) {
        continue;
      }
      const parsed = readRow(tab, row, seen, issues);
      if (parsed !== null) {
        rows.push(parsed);
      }
    }
  }

  const sourceVersion = workbook.tables.get(GUIDE_TAB_NAME)?.headers[1] ?? "";
  return { sourceVersion: sourceVersion === "" ? null : sourceVersion, rows, issues };
}

function readRow(
  tab: BankTab,
  row: SheetRow,
  seen: Map<string, string>,
  issues: ImportIssue[],
): SimpleRow | null {
  const columns = columnsFor(tab.track);
  const read = (key: SimpleColumnKey): string => {
    const item = columns.find((candidate) => candidate.key === key);
    return item === undefined ? "" : (row.cells[item.header] ?? "");
  };
  const code = read("code").toUpperCase();
  let valid = true;
  const report = (severity: ImportIssue["severity"], message: string): void => {
    valid = valid && severity !== "error";
    issues.push({ severity, tab: tab.tabName, row: row.rowNumber, code: code === "" ? null : code, message });
  };

  if (code !== "") {
    const prefix = codePrefix(tab.source);
    if (!QUESTION_CODE_PATTERN.test(code) || !code.startsWith(`${prefix}-`)) {
      report("error", `Mã câu ở tab này phải có dạng ${prefix}-001. Nếu là câu mới, hãy xóa ô mã để hệ thống tự cấp.`);
    }
    const previous = seen.get(code);
    if (previous !== undefined) {
      report("error", `Mã câu bị lặp (đã có ở ${previous}). Nếu bạn vừa sao chép dòng, hãy xóa ô mã của dòng mới.`);
    } else {
      seen.set(code, `tab ${tab.tabName}, dòng ${row.rowNumber}`);
    }
  }

  for (const item of columns) {
    if (item.maxLength !== null && read(item.key).length > item.maxLength) {
      report("error", `Cột "${item.header}" dài quá ${item.maxLength} ký tự.`);
    }
  }

  const text = read("text");
  if (text === "") {
    report("error", "Thiếu nội dung ở cột Câu hỏi.");
  }

  const choose = <T>(
    key: SimpleColumnKey,
    header: string,
    options: ReadonlyArray<readonly [T, readonly string[]]>,
    fallback: T,
    allowed: readonly string[],
  ): T => {
    const raw = read(key);
    if (raw === "") {
      return fallback;
    }
    const found = matchChoice(raw, options);
    if (found === undefined) {
      report("error", `Cột "${header}" đang là "${raw}". Hãy chọn một trong ${quoted(allowed)}.`);
      return fallback;
    }
    return found;
  };

  let pillar: QuestionPillar | null = null;
  if (tab.track !== "profile") {
    if (read("pillar") === "") {
      report("error", "Chưa chọn Trụ cột (E, S hoặc G).");
    }
    pillar = choose<QuestionPillar | null>(
      "pillar",
      "Trụ cột",
      QUESTION_PILLARS.map((value) => [value, [value, PILLAR_CHOICES[value]]] as const),
      null,
      Object.values(PILLAR_CHOICES),
    );
  }

  const types = inputTypesFor(tab.track);
  const rawType = read("inputType");
  let inputType = tab.track === "profile" ? "TEXT" : "PRACTICE";
  if (rawType !== "") {
    const found = matchChoice(
      rawType,
      inputTypesFor("profile").map((value) => [value, [value, inputTypeLabel(value)]] as const),
    );
    if (found === undefined) {
      report("error", `Không có Loại trả lời "${rawType}". Hãy chọn trong danh sách.`);
    } else if (!types.includes(found)) {
      report("error", `Loại trả lời "${rawType}" chỉ dùng ở tab Hồ sơ.`);
    } else {
      inputType = found;
    }
  }

  const required = choose<boolean>(
    "required",
    "Bắt buộc",
    REQUIRED_CHOICES.map((value) => [value !== OPTIONAL_LABEL, [value]] as const),
    true,
    REQUIRED_CHOICES,
  );
  const declarationLevel = choose<QuestionTier>(
    "declarationLevel",
    "Mức khai báo",
    TIER_CHOICES.map((value) => [value === EXTENDED_LABEL ? "extended" : "basic", [value]] as const),
    "basic",
    TIER_CHOICES,
  );
  const reviewStatus = choose<QuestionReviewStatus>(
    "reviewStatus",
    "Trạng thái duyệt",
    BANK_REVIEW_STATUSES.map((value) => [value, [BANK_REVIEW_LABELS[value]]] as const),
    "pending",
    REVIEW_CHOICES,
  );

  const reviewedOnText = read("reviewedOn");
  const reviewedOn = normalizeSheetDate(reviewedOnText);
  if (reviewedOnText !== "" && reviewedOn === null) {
    report("warning", `Không đọc được ngày duyệt "${reviewedOnText}", đã để trống. Hãy ghi dạng 28/11/2026.`);
  }

  if (!valid) {
    return null;
  }
  const orNull = (key: SimpleColumnKey): string | null => (read(key) === "" ? null : read(key));
  return {
    tab,
    rowNumber: row.rowNumber,
    code,
    pillar,
    topic: read("topic"),
    text,
    guidance: orNull("guidance"),
    evidenceHint: orNull("evidenceHint"),
    improvementHint: orNull("improvementHint"),
    inputType,
    unit: orNull("unit"),
    required,
    declarationLevel,
    reviewStatus,
    reviewNote: orNull("reviewNote"),
    reviewedBy: orNull("reviewedBy"),
    reviewedOn,
  };
}
