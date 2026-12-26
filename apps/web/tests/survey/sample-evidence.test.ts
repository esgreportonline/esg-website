import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Question } from "@esg/shared";

import { planSampleEvidence } from "../../src/features/survey/lib/sample-evidence";
import { createSampleAnswers } from "../../src/features/survey/lib/sample-fill";

function question(id: string, inputType: Question["inputType"]): Question {
  return {
    id,
    groupId: "g1",
    order: 0,
    text: `Câu ${id}`,
    topic: "",
    source: "VSME",
    tier: "CORE",
    inputType,
    unit: "",
    required: true,
    improvementHint: "",
    guidance: { meaning: "", example: "", evidence: "" },
  } as unknown as Question;
}

describe("planSampleEvidence", () => {
  it("chọn tối đa 4 câu có ô minh chứng và xoay vòng các loại tệp", () => {
    const questions = Array.from({ length: 12 }, (_, n) =>
      question(`Q${n}`, "NUMBER"),
    );
    const answers = createSampleAnswers(questions);
    const plans = planSampleEvidence(questions, answers);
    assert.equal(plans.length, 4);
    assert.deepEqual(
      plans.map((plan) => plan.kind),
      ["relevant", "unrelated", "blank", "relevant"],
    );
  });

  it("bỏ qua câu không có ô minh chứng", () => {
    const questions = [question("P1", "PRESENCE"), question("N1", "NUMBER")];
    const plans = planSampleEvidence(questions, createSampleAnswers(questions));
    assert.deepEqual(
      plans.map((plan) => plan.questionId),
      ["N1"],
    );
  });
});
