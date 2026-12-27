import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Question } from "@esg/shared";

import { toReportAnswers } from "../../src/features/survey/report/create-report";
import type { AnswerMap, GroupEntry } from "../../src/features/survey/types";

const question = {
  id: "C-001",
  groupId: "g1",
  order: 0,
  text: "Câu hỏi",
  topic: "",
  source: "VSME",
  tier: "CORE",
  inputType: "PRACTICE",
  unit: "",
  required: true,
  improvementHint: "",
  guidance: { meaning: "", example: "", evidence: "" },
} as unknown as Question;

const entries = [
  {
    pillarId: "E",
    pillarName: "Môi trường",
    pillarIcon: "leaf",
    group: { id: "g1", title: "Nhóm", questions: [question] },
  },
] as unknown as readonly GroupEntry[];

const fileA = new File(["a"], "a.png", { type: "image/png" });
const fileB = new File(["b"], "b.png", { type: "image/png" });
const fileC = new File(["c"], "c.png", { type: "image/png" });

const answers = {
  "C-001": {
    value: "yes",
    number: "",
    description: "",
    evidence: [
      { id: "1", file: fileA },
      { id: "2", file: fileB },
      { id: "3", file: fileC },
    ],
  },
} as unknown as AnswerMap;

describe("toReportAnswers", () => {
  it("gắn trạng thái kiểm tra cho từng tệp minh chứng", () => {
    const statuses = new Map<File, "valid" | "invalid" | "pending">([
      [fileA, "valid"],
      [fileB, "invalid"],
      [fileC, "pending"],
    ]);
    const result = toReportAnswers(entries, answers, (file) => statuses.get(file) ?? null);
    assert.deepEqual(
      result["C-001"]?.evidence.map((item) => item.review),
      ["valid", "invalid", "unchecked"],
    );
  });

  it("tệp không có trạng thái được tính là chưa kiểm tra", () => {
    const result = toReportAnswers(entries, answers);
    assert.deepEqual(
      result["C-001"]?.evidence.map((item) => item.review),
      ["unchecked", "unchecked", "unchecked"],
    );
  });
});
