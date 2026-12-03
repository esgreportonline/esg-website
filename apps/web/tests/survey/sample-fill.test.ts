import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { INPUT_TYPES, getAnswerIssues } from "@esg/shared";
import type { Question } from "@esg/shared";

import { COMPANY_INITIAL_VALUES } from "../../src/features/company";
import {
  createSampleAnswers,
  createSampleCompany,
} from "../../src/features/survey/lib/sample-fill";

function question(id: string, inputType: Question["inputType"]): Question {
  return {
    id,
    groupId: "g1",
    order: 0,
    text: "Câu hỏi",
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

describe("createSampleAnswers", () => {
  it("produces a complete answer for every input type", () => {
    const questions = INPUT_TYPES.flatMap((type) =>
      [0, 1, 2, 3].map((n) => question(`${type}-${n}`, type)),
    );
    const answers = createSampleAnswers(questions);
    assert.equal(answers.length, questions.length);
    for (const [index, answer] of answers.entries()) {
      const target = questions[index];
      assert.ok(target);
      assert.deepEqual(getAnswerIssues(target, answer), []);
    }
  });
});

describe("createSampleCompany", () => {
  it("fills the required profile fields and keeps the given year", () => {
    const company = createSampleCompany(COMPANY_INITIAL_VALUES, "2026");
    assert.notEqual(company.name, "");
    assert.notEqual(company.industry, "");
    assert.notEqual(company.headcount, "");
    assert.notEqual(company.address, "");
    assert.notEqual(company.reportPeriod, "");
    assert.equal(company.reportYear, "2026");
  });
});
