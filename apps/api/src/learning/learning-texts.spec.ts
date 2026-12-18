import { describe, expect, it } from "vitest";

import { applyResponseTexts, collectReleaseTexts, collectResponseTexts } from "./learning-texts.js";

describe("collectReleaseTexts", () => {
  it("gom chữ học viên đọc, bỏ trùng, bỏ chuỗi rỗng", () => {
    const texts = collectReleaseTexts({
      questions: [
        { prompt: "Câu 1", topic: "Chủ đề A", options: ["Đúng", "Sai"] },
        { prompt: "Câu 2", topic: "Chủ đề A", options: ["Đúng", ""] },
      ],
      assets: [{ title: "Video mở đầu", description: "" }],
      practiceTasks: [
        {
          code: "P2",
          level: 2,
          industry: "general",
          title: "Bài P2",
          deliverables: "Nộp báo cáo",
          format: "PDF",
          condition: "Làm trong 7 ngày",
          criteria: [{ code: "C1", title: "Dữ liệu", weight: 25, required: true, description: "Có minh chứng" }],
        },
      ],
    });

    expect(texts).toEqual(
      expect.arrayContaining(["Câu 1", "Chủ đề A", "Đúng", "Sai", "Video mở đầu", "Bài P2", "Dữ liệu", "Có minh chứng"]),
    );
    expect(texts.filter((text) => text === "Đúng")).toHaveLength(1);
    expect(texts).not.toContain("");
  });
});

describe("response texts", () => {
  const body = {
    questions: [
      { code: "Q1", prompt: " Câu 1 ", format: "text", options: ["Đúng", "Sai"], asset: null },
    ],
    task: { title: "Bài P2", format: "PDF", deliverables: "Nộp báo cáo", criteria: [{ title: "Dữ liệu" }] },
    result: { reviewTopics: ["Chủ đề A"], grade: "A" },
  };

  it("chỉ lấy các trường hiển thị, không lấy mã hay enum", () => {
    const texts = collectResponseTexts(body);

    expect(texts).toContain("Câu 1");
    expect(texts).toContain("PDF");
    expect(texts).toContain("Chủ đề A");
    expect(texts).not.toContain("text");
    expect(texts).not.toContain("Q1");
    expect(texts).not.toContain("A");
  });

  it("thay bằng bản dịch và giữ nguyên chỗ chưa có", () => {
    const map = new Map([
      ["Câu 1", "Question 1"],
      ["Đúng", "True"],
      ["Chủ đề A", "Topic A"],
    ]);
    const result = applyResponseTexts(body, map) as typeof body;

    expect(result.questions[0]?.prompt).toBe("Question 1");
    expect(result.questions[0]?.options).toEqual(["True", "Sai"]);
    expect(result.questions[0]?.format).toBe("text");
    expect(result.result.reviewTopics).toEqual(["Topic A"]);
    expect(result.task.title).toBe("Bài P2");
    expect(body.questions[0]?.prompt).toBe(" Câu 1 ");
  });
});

describe("review comments", () => {
  it("collects review comments and translates the comment key", () => {
    expect(collectReleaseTexts({ questions: [], assets: [], practiceTasks: [], reviewComments: [" Làm tốt ", ""] })).toEqual(["Làm tốt"]);
    const map = new Map([["Làm tốt", "Well done"]]);
    expect(applyResponseTexts({ review: { comment: "Làm tốt", decision: "approved" } }, map)).toEqual({
      review: { comment: "Well done", decision: "approved" },
    });
  });
});
