import { describe, expect, it } from "vitest";

import type { PracticeCriterion } from "../database/schema/index.js";
import { buildScores, normalizeLinks, scorePractice } from "./practice.js";

const CRITERIA: PracticeCriterion[] = [
  { code: "C1", title: "a", weight: 25, required: true, description: "" },
  { code: "C2", title: "b", weight: 25, required: true, description: "" },
  { code: "C3", title: "c", weight: 20, required: true, description: "" },
  { code: "C4", title: "d", weight: 20, required: true, description: "" },
  { code: "C5", title: "e", weight: 10, required: false, description: "" },
];

function scoresOf(values: number[]) {
  const rows = buildScores(
    CRITERIA,
    CRITERIA.map((criterion, index) => ({ code: criterion.code, score: values[index] ?? 0 })),
  );
  expect(rows).not.toBeNull();
  return rows ?? [];
}

describe("scorePractice", () => {
  it("passes with full marks", () => {
    const result = scorePractice(scoresOf([4, 4, 4, 4, 4]));
    expect(result.percent).toBe(100);
    expect(result.passes).toBe(true);
  });
  it("passes exactly at 80", () => {
    const result = scorePractice(scoresOf([4, 4, 3, 3, 0]));
    expect(result.percent).toBe(80);
    expect(result.passes).toBe(true);
    expect(scorePractice(scoresOf([3, 3, 3, 3, 3])).percent).toBe(75);
  });
  it("fails when a required criterion is below 2 even with high total", () => {
    const result = scorePractice(scoresOf([4, 4, 4, 1, 4]));
    expect(result.percent).toBeGreaterThanOrEqual(80);
    expect(result.requiredMet).toBe(false);
    expect(result.passes).toBe(false);
  });
  it("allows a non-required criterion below 2", () => {
    const result = scorePractice(scoresOf([4, 4, 4, 4, 0]));
    expect(result.percent).toBe(90);
    expect(result.passes).toBe(true);
  });
  it("fails below 80", () => {
    expect(scorePractice(scoresOf([3, 3, 3, 3, 4])).passes).toBe(false);
  });
});

describe("buildScores", () => {
  it("rejects missing, duplicate, out-of-range and fractional scores", () => {
    expect(buildScores(CRITERIA, [{ code: "C1", score: 4 }])).toBe(null);
    const base = CRITERIA.map((criterion) => ({ code: criterion.code, score: 3 }));
    expect(buildScores(CRITERIA, [...base.slice(0, 4), { code: "C4", score: 3 }])).toBe(null);
    expect(buildScores(CRITERIA, base.map((item, i) => (i === 0 ? { ...item, score: 5 } : item)))).toBe(null);
    expect(buildScores(CRITERIA, base.map((item, i) => (i === 0 ? { ...item, score: 2.5 } : item)))).toBe(null);
    expect(buildScores(CRITERIA, base.map((item, i) => (i === 0 ? { ...item, code: "X" } : item)))).toBe(null);
  });
});

describe("normalizeLinks", () => {
  it("keeps https links, drops blanks and duplicates", () => {
    expect(normalizeLinks(["https://a.example/x", " ", "https://a.example/x"])).toEqual(["https://a.example/x"]);
  });
  it("rejects non-https and credentials", () => {
    expect(normalizeLinks(["http://a.example"])).toBe(null);
    expect(normalizeLinks(["javascript:alert(1)"])).toBe(null);
    expect(normalizeLinks(["https://u:p@a.example"])).toBe(null);
    expect(normalizeLinks(["không phải link"])).toBe(null);
  });
});
