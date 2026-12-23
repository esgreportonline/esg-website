import { describe, expect, it } from "vitest";

import {
  buildLearningWorkbook,
  templateData,
  type WorkbookData,
} from "./learning-workbook.js";
import { parseLearningWorkbook } from "./parse-learning-workbook.js";
import type { ParsedQuestion } from "./learning.types.js";

function question(
  overrides: Partial<ParsedQuestion> & Pick<ParsedQuestion, "code" | "level">,
): ParsedQuestion {
  return {
    industry: "general",
    cluster: "esg",
    domain: null,
    format: "text",
    topic: "Chủ đề",
    prompt: "Câu hỏi có dấu tiếng Việt: Ê, ơ, ư?",
    options: ["Một", "Hai", "Ba", "Bốn"],
    answerKey: [1],
    explanation: "Giải thích",
    assetCode: null,
    requiredStudy: false,
    requiredAssetCode: null,
    minSeconds: 0,
    points: 1,
    source: "Nguồn",
    approval: "pending",
    reviewer: null,
    reviewedOn: null,
    note: null,
    position: 1,
    ...overrides,
  };
}

async function roundTrip(data: WorkbookData) {
  return parseLearningWorkbook(await buildLearningWorkbook(data));
}

describe("learning workbook", () => {
  it("template opens and has no structural errors besides missing questions", async () => {
    const parsed = await roundTrip(templateData());
    expect(parsed.assets).toHaveLength(5);
    expect(parsed.practiceTasks).toHaveLength(1);
    expect(parsed.config.openLevels).toEqual([1]);
    expect(parsed.questions.map((item) => item.code)).toEqual([
      "L1-ESG-001",
      "L1-ERO-001",
    ]);
    expect(parsed.questions[1]?.answerKey).toEqual([0, 2]);
    const messages = parsed.issues
      .filter((issue) => issue.severity === "error")
      .map((issue) => issue.message);
    expect(
      messages.every(
        (message) =>
          message.includes("Không đủ câu") || message.includes("Level 4"),
      ),
    ).toBe(true);
  });

  it("round-trips questions, assets, config and practice tasks", async () => {
    const base = templateData();
    const data: WorkbookData = {
      contentVersion: "15/12/2026",
      config: {
        ...base.config,
        openLevels: [1, 2, 4],
        retryCooldownHours: 6,
        overallPassRate: 0.75,
        mandatoryVideos: ["VID-START", "VID-BRAND"],
      },
      practiceTasks: [
        ...base.practiceTasks,
        {
          code: "P4-MAN",
          level: 4,
          industry: "manufacturing",
          title: "Bài ngành sản xuất",
          deliverables: "Hồ sơ",
          format: "PDF",
          condition: "",
          criteria: [
            {
              code: "P4-MAN-C1",
              title: "Tiêu chí 1",
              weight: 60,
              required: true,
              description: "A",
            },
            {
              code: "P4-MAN-C2",
              title: "Tiêu chí 2",
              weight: 40,
              required: false,
              description: "",
            },
          ],
        },
      ],
      assets: base.assets,
      questions: [
        question({
          code: "L1-ESG-001",
          level: 1,
          domain: "data_evidence",
          approval: "approved",
          reviewer: "Admin",
          reviewedOn: "2026-12-15",
          answerKey: [0, 3],
        }),
        question({
          code: "L1-ERO-001",
          level: 1,
          cluster: "platform",
          format: "image",
          assetCode: "IMG-EXAMPLE",
          requiredStudy: true,
          minSeconds: 45,
          position: 2,
        }),
        question({
          code: "L4-ESG-001",
          level: 4,
          industry: "hospitality",
          format: "video",
          assetCode: "VID-START",
          requiredAssetCode: "VID-CYCLE",
          points: 2,
          note: "Ghi chú",
          position: 3,
        }),
      ],
    };
    const parsed = await roundTrip(data);
    expect(parsed.contentVersion).toBe("15/12/2026");
    expect(parsed.config.openLevels).toEqual([1, 2, 4]);
    expect(parsed.config.retryCooldownHours).toBe(6);
    expect(parsed.config.overallPassRate).toBe(0.75);
    expect(parsed.config.mandatoryVideos).toEqual(["VID-START", "VID-BRAND"]);
    expect(parsed.practiceTasks).toEqual(data.practiceTasks);
    expect(parsed.config.matrix["4"]).toEqual(data.config.matrix["4"]);
    expect(parsed.assets).toEqual(data.assets);
    const byCode = new Map(parsed.questions.map((item) => [item.code, item]));
    for (const original of data.questions) {
      const expected = { ...original, position: 0 };
      const actual = {
        ...(byCode.get(original.code) as ParsedQuestion),
        position: 0,
      };
      expect(actual).toEqual(expected);
    }
  });

  it("rejects invalid open_levels", async () => {
    const data = templateData();
    data.config.openLevels = [9];
    const parsed = await roundTrip(data);
    expect(
      parsed.issues.some((issue) => issue.message.includes("open_levels")),
    ).toBe(true);
  });
});
