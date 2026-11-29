import { codePrefix, planLayout } from "./bank-layout.js";
import { defaultEvidenceCode } from "./bank-defaults.js";
import { BANK_TABS, type BankTab } from "./question-bank.constants.js";
import type { ImportIssue, ParsedBank, ParsedGroup, ParsedQuestion } from "./question-bank.types.js";
import { fold, type SimpleRow, type SimpleSheet } from "./parse-simple-bank.js";
import type { QuestionSource } from "../database/schema/index.js";

export interface AssembleContext {
  readonly version: string;
  readonly known: readonly ParsedQuestion[];
  readonly reviewer: string;
  readonly today: string;
}

interface CodedRow extends SimpleRow {
  readonly previous: ParsedQuestion | null;
  readonly matchedByText: boolean;
}

const HIGHEST_NUMBER = 999;

function numberOf(code: string, prefix: string): number {
  return code.startsWith(`${prefix}-`) ? Number(code.slice(prefix.length + 1)) || 0 : 0;
}

function assignCodes(
  rows: readonly SimpleRow[],
  known: readonly ParsedQuestion[],
  issues: ImportIssue[],
): CodedRow[] {
  const byCode = new Map<string, ParsedQuestion>();
  for (const question of known) {
    if (!byCode.has(question.code)) {
      byCode.set(question.code, question);
    }
  }
  const byText = new Map<string, ParsedQuestion[]>();
  for (const question of byCode.values()) {
    const key = `${question.source}|${fold(question.text)}`;
    byText.set(key, [...(byText.get(key) ?? []), question]);
  }
  const claimed = new Set(rows.map((row) => row.code).filter((code) => code !== ""));
  const highest = new Map<string, number>();
  const nextCode = (source: QuestionSource): string => {
    const prefix = codePrefix(source);
    const current =
      highest.get(prefix) ??
      Math.max(0, ...[...byCode.keys(), ...claimed].map((code) => numberOf(code, prefix)));
    highest.set(prefix, current + 1);
    return `${prefix}-${String(current + 1).padStart(3, "0")}`;
  };

  return rows.map((row) => {
    let { code } = row;
    let matchedByText = false;
    if (code === "") {
      const same = byText
        .get(`${row.tab.source}|${fold(row.text)}`)
        ?.find((question) => !claimed.has(question.code));
      code = same?.code ?? nextCode(row.tab.source);
      matchedByText = same !== undefined;
      claimed.add(code);
      if (same === undefined && numberOf(code, codePrefix(row.tab.source)) > HIGHEST_NUMBER) {
        issues.push({
          severity: "error",
          tab: row.tab.tabName,
          row: row.rowNumber,
          code: null,
          message: "Đã dùng hết mã câu của tab này. Hãy liên hệ lập trình viên.",
        });
      }
    }
    const previous = byCode.get(code);
    return {
      ...row,
      code,
      matchedByText,
      previous: previous?.source === row.tab.source ? previous : null,
    };
  });
}

function proposeGroups(rows: readonly CodedRow[], tab: BankTab, taken: Set<string>): string[] {
  const prefix = codePrefix(tab.source);
  const proposed: string[] = [];
  let number = 0;
  const freshCode = (): string => {
    let code = "";
    do {
      number += 1;
      code = `${prefix}-G${String(number).padStart(2, "0")}`;
    } while (taken.has(code));
    taken.add(code);
    return code;
  };

  rows.forEach((row, index) => {
    const own = row.previous?.saveGroup;
    if (own !== undefined) {
      proposed.push(own);
      return;
    }
    const before = proposed[index - 1];
    const following = rows.slice(index + 1).find((candidate) => candidate.previous !== null);
    const after = rows[index + 1];
    if (before !== undefined && following?.previous?.saveGroup === before) {
      proposed.push(before);
    } else if (before !== undefined && rows[index - 1]?.topic === row.topic) {
      proposed.push(before);
    } else if (after?.previous && after.topic === row.topic) {
      proposed.push(after.previous.saveGroup);
    } else {
      proposed.push(freshCode());
    }
  });
  return proposed;
}

function capabilitiesOf(known: readonly ParsedQuestion[], source: QuestionSource): string[] {
  const value = known.find((question) => question.source === source)?.route["capability_any"];
  return Array.isArray(value) ? value.map(String) : [];
}

function evidenceOf(row: CodedRow): Record<string, unknown> | null {
  const { previous } = row;
  if (previous === null) {
    return { code: defaultEvidenceCode(row.inputType) };
  }
  const rule = previous.evidenceRule;
  if (
    rule !== null &&
    previous.inputType !== row.inputType &&
    rule["code"] === defaultEvidenceCode(previous.inputType)
  ) {
    return { ...rule, code: defaultEvidenceCode(row.inputType) };
  }
  return rule;
}

export function assembleSimpleBank(sheet: SimpleSheet, context: AssembleContext): ParsedBank {
  const issues: ImportIssue[] = [...sheet.issues];
  const rows = assignCodes(sheet.rows, context.known, issues);
  const taken = new Set(context.known.map((question) => question.saveGroup));

  const items = BANK_TABS.flatMap((tab) => {
    const own = rows.filter((row) => row.tab.source === tab.source);
    const groups = proposeGroups(own, tab, taken);
    return own.map((row, index) => ({
      key: row.code,
      source: tab.source,
      topic: row.topic,
      groupCode: groups[index] as string,
    }));
  });
  const layout = planLayout(items, [...taken]);

  const questions = rows.map((row): ParsedQuestion => {
    const { tab, previous } = row;
    const placement = layout.placements.get(row.code);
    const newlyApproved = row.reviewStatus === "approved" && previous?.reviewStatus !== "approved";
    const kept = row.matchedByText && !newlyApproved && row.reviewStatus === "approved" ? previous : null;
    return {
      code: row.code,
      tabName: tab.tabName,
      sourceRow: row.rowNumber,
      source: tab.source,
      track: tab.track,
      saveGroup: placement?.groupCode ?? "",
      position: placement?.position ?? 0,
      pillar: row.pillar,
      topic: row.topic,
      text: row.text,
      inputType: row.inputType,
      unit: row.unit,
      required: row.required,
      guidance: row.guidance,
      evidenceHint: row.evidenceHint,
      improvementHint: row.improvementHint,
      declarationLevel: row.declarationLevel,
      route:
        previous?.route ??
        (tab.track === "sector"
          ? { sector_any: [tab.source], capability_any: capabilitiesOf(context.known, tab.source) }
          : {}),
      evidenceRule: evidenceOf(row),
      reviewStatus: row.reviewStatus,
      reviewNote: row.reviewNote,
      reviewedBy: row.reviewedBy ?? (newlyApproved ? context.reviewer : (kept?.reviewedBy ?? null)),
      reviewedOn: row.reviewedOn ?? (newlyApproved ? context.today : (kept?.reviewedOn ?? null)),
      rolloutStatus: previous?.rolloutStatus ?? "not_started",
      reportSection: previous?.reportSection ?? null,
      sourceRef: previous?.sourceRef ?? null,
    };
  });

  const groups = layout.groups.map(
    (group): ParsedGroup => ({
      code: group.code,
      tabName: questions.find((question) => question.saveGroup === group.code)?.tabName ?? "",
      track: group.track,
      position: group.position,
      title: group.title,
    }),
  );
  return { version: context.version, groups, questions, issues };
}
