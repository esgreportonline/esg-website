import { describe, expect, it } from "vitest";

import type { LearningMatrixRow } from "../database/schema/index.js";
import {
  buildExam,
  displayToOriginal,
  formatCredentialId,
  gradeAttempt,
  gradeLabel,
  normalizeSelection,
  originalToDisplay,
  type ExamQuestion,
} from "./exam.js";

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function question(code: string, over: Partial<ExamQuestion> = {}): ExamQuestion {
  return {
    code,
    cluster: "esg",
    industry: "general",
    domain: "environment",
    points: 1,
    optionCount: 4,
    answerKey: [0],
    ...over,
  };
}

function pool(level: number): ExamQuestion[] {
  const items: ExamQuestion[] = [];
  for (let index = 0; index < 32; index += 1) {
    items.push(question(`L${level}-E${index}`));
  }
  for (let index = 0; index < 8; index += 1) {
    items.push(question(`L${level}-P${index}`, { cluster: "platform", domain: "reporting_action" }));
  }
  return items;
}

const MATRIX_1: LearningMatrixRow = { total: 20, esg: 16, platform: 4, minutes: 30, note: "" };
const CONFIG = { overallPassRate: 0.8, platformPassRate: 0.8, platformScoreShare: 0.2 };

describe("buildExam", () => {
  it("builds 16 ESG and 4 platform questions without duplicates", () => {
    const exam = buildExam({
      level: 1,
      industry: "general",
      matrix: MATRIX_1,
      pool: pool(1),
      seenCodes: [],
      rng: seeded(1),
    });
    expect(exam).not.toBeNull();
    expect(exam).toHaveLength(20);
    expect(new Set(exam?.map((item) => item.code)).size).toBe(20);
    expect(exam?.filter((item) => item.code.includes("-P"))).toHaveLength(4);
    for (const item of exam ?? []) {
      expect([...item.order].sort()).toEqual([0, 1, 2, 3]);
    }
  });

  it("prefers questions not seen before", () => {
    const first = buildExam({ level: 1, industry: "general", matrix: MATRIX_1, pool: pool(1), seenCodes: [], rng: seeded(2) });
    const seen = (first ?? []).map((item) => item.code);
    const second = buildExam({ level: 1, industry: "general", matrix: MATRIX_1, pool: pool(1), seenCodes: seen, rng: seeded(3) });
    const overlapEsg = (second ?? []).filter((item) => seen.includes(item.code) && item.code.includes("-E"));
    expect(overlapEsg).toHaveLength(0);
  });

  it("returns null when the pool is too small", () => {
    expect(
      buildExam({ level: 1, industry: "general", matrix: MATRIX_1, pool: pool(1).slice(0, 10), seenCodes: [], rng: seeded(4) }),
    ).toBeNull();
  });

  it("builds a level 4 exam with 8 common, 4 industry and 3 platform questions", () => {
    const matrix: LearningMatrixRow = { total: 15, esg: 12, platform: 3, minutes: 40, note: "" };
    const items = pool(4);
    for (const industry of ["manufacturing", "education"] as const) {
      for (let index = 0; index < 4; index += 1) {
        items.push(question(`L4-${industry}-${index}`, { industry }));
      }
    }
    const exam = buildExam({ level: 4, industry: "education", matrix, pool: items, seenCodes: [], rng: seeded(5) });
    expect(exam).toHaveLength(15);
    expect(exam?.filter((item) => item.code.startsWith("L4-education"))).toHaveLength(4);
    expect(exam?.some((item) => item.code.startsWith("L4-manufacturing"))).toBe(false);
  });
});

describe("selection mapping", () => {
  it("maps display indexes to original indexes and back", () => {
    const item = { code: "Q", order: [2, 0, 3, 1] };
    expect(displayToOriginal(item, [0, 3])).toEqual([1, 2]);
    expect(originalToDisplay(item, [1, 2])).toEqual([0, 3]);
    expect(displayToOriginal(item, [9, -1, 1.5])).toEqual([]);
  });

  it("normalizes duplicates and range", () => {
    expect(normalizeSelection([3, 1, 1, 7], 4)).toEqual([1, 3]);
  });
});

describe("gradeAttempt", () => {
  const items = [
    { code: "E1", order: [0, 1, 2, 3] },
    { code: "E2", order: [0, 1, 2, 3] },
    { code: "P1", order: [0, 1, 2, 3] },
    { code: "P2", order: [0, 1, 2, 3] },
  ];
  const questions = new Map<string, ExamQuestion>([
    ["E1", question("E1")],
    ["E2", question("E2", { answerKey: [1, 2], domain: "social" })],
    ["P1", question("P1", { cluster: "platform", domain: "reporting_action" })],
    ["P2", question("P2", { cluster: "platform", domain: null })],
  ]);

  it("scores exact matches and weights platform at 20%", () => {
    const result = gradeAttempt(items, questions, { E1: [0], E2: [1, 2], P1: [0], P2: [0] }, CONFIG);
    expect(result.scoreTotal).toBe(100);
    expect(result.passedTheory).toBe(true);
    expect(result.grade).toBe("Distinction");
    expect(result.domains.social).toEqual({ earned: 1, max: 1 });
    expect(result.domains.environment).toEqual({ earned: 1, max: 1 });
  });

  it("gives no credit to partial multi-answer selections", () => {
    const result = gradeAttempt(items, questions, { E1: [0], E2: [1], P1: [0], P2: [0] }, CONFIG);
    expect(result.scoreEsg).toBe(50);
  });

  it("fails when platform is below 80 even if total is above 80", () => {
    const many = Array.from({ length: 20 }, (_, index) => ({ code: `E${index}`, order: [0, 1, 2, 3] }));
    const platform = [{ code: "P1", order: [0, 1, 2, 3] }, { code: "P2", order: [0, 1, 2, 3] }];
    const map = new Map<string, ExamQuestion>();
    for (const item of many) {
      map.set(item.code, question(item.code));
    }
    map.set("P1", question("P1", { cluster: "platform" }));
    map.set("P2", question("P2", { cluster: "platform" }));
    const answers: Record<string, number[]> = { P1: [0], P2: [3] };
    for (const item of many) {
      answers[item.code] = [0];
    }
    const result = gradeAttempt([...many, ...platform], map, answers, CONFIG);
    expect(result.scoreTotal).toBe(90);
    expect(result.scorePlatform).toBe(50);
    expect(result.passedTheory).toBe(false);
  });

  it("treats unanswered questions as zero", () => {
    const result = gradeAttempt(items, questions, {}, CONFIG);
    expect(result.scoreTotal).toBe(0);
    expect(result.passedTheory).toBe(false);
  });
});

describe("labels", () => {
  it("maps score ranges to grades", () => {
    expect([59.9, 60, 79.9, 80, 89.9, 90, 100].map(gradeLabel)).toEqual([
      "Not yet passed",
      "Developing",
      "Developing",
      "Proficient",
      "Proficient",
      "Distinction",
      "Distinction",
    ]);
  });

  it("formats credential ids", () => {
    expect(formatCredentialId(1, 2026, 7)).toBe("ERO-L1-2026-000007");
  });
});
