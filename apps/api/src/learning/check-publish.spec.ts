import { describe, expect, it } from "vitest";

import { DEFAULT_CONFIG } from "./parse-learning-workbook.js";
import { checkPublishable, requiredAssetCodes, type PublishAsset, type PublishQuestion } from "./check-publish.js";

const config = {
  ...DEFAULT_CONFIG,
  matrix: { "1": { total: 3, esg: 2, platform: 1, minutes: 30, note: "" } },
};

function question(code: string, patch: Partial<PublishQuestion> = {}): PublishQuestion {
  return {
    code,
    level: 1,
    industry: "general",
    cluster: "esg",
    domain: "environment",
    approval: "approved",
    assetCode: null,
    requiredAssetCode: null,
    requiredStudy: false,
    ...patch,
  };
}

const videos: PublishAsset[] = DEFAULT_CONFIG.mandatoryVideos.map((code) => ({
  code,
  kind: "video",
  approval: "approved",
  hasFile: true,
}));

function base(): PublishQuestion[] {
  return [
    question("L1-ESG-001"),
    question("L1-ESG-002"),
    question("L1-ESG-003"),
    question("L1-ERO-001", { cluster: "platform" }),
    question("L1-ERO-002", { cluster: "platform" }),
  ];
}

describe("checkPublishable", () => {
  it("đủ câu đã duyệt và học liệu thì không có lỗi", () => {
    const issues = checkPublishable({ questions: base(), assets: videos, config, practiceTasks: [], allowPending: false });

    expect(issues.filter((issue) => issue.severity === "error")).toEqual([]);
  });

  it("production chặn khi câu chưa duyệt làm thiếu câu", () => {
    const questions = base().map((item) => ({ ...item, approval: "pending" }));
    const issues = checkPublishable({ questions, assets: videos, config, practiceTasks: [], allowPending: false });

    expect(issues.some((issue) => issue.severity === "error" && issue.message.includes("dùng được"))).toBe(true);
  });

  it("môi trường thử cho phép câu chờ duyệt", () => {
    const questions = base().map((item) => ({ ...item, approval: "pending" }));
    const issues = checkPublishable({ questions, assets: videos, config, practiceTasks: [], allowPending: true });

    expect(issues.filter((issue) => issue.severity === "error")).toEqual([]);
  });

  it("thiếu nhóm năng lực là lỗi ở production, cảnh báo ở môi trường thử", () => {
    const questions = base().map((item) => ({ ...item, domain: null }));

    expect(
      checkPublishable({ questions, assets: videos, config, practiceTasks: [], allowPending: false }).some(
        (issue) => issue.severity === "error" && issue.message.includes("nhóm năng lực"),
      ),
    ).toBe(true);
    expect(
      checkPublishable({ questions, assets: videos, config, practiceTasks: [], allowPending: true }).some(
        (issue) => issue.severity === "error",
      ),
    ).toBe(false);
  });

  it("chặn khi video bắt buộc chưa có tệp", () => {
    const assets = videos.map((asset, index) => ({ ...asset, hasFile: index !== 0 }));
    const issues = checkPublishable({ questions: base(), assets, config, practiceTasks: [], allowPending: false });

    expect(issues.some((issue) => issue.severity === "error" && issue.message.includes("VID-START"))).toBe(true);
  });

  it("cảnh báo học liệu không câu hỏi nào dùng, không cảnh báo video bắt buộc", () => {
    const assets: PublishAsset[] = [...videos, { code: "IMG-LONE", kind: "image", approval: "approved", hasFile: true }];
    const issues = checkPublishable({ questions: base(), assets, config, practiceTasks: [], allowPending: false });
    const unused = issues.filter((issue) => issue.tab === "HOC_LIEU");

    expect(unused).toHaveLength(1);
    expect(unused[0]?.severity).toBe("warning");
    expect(unused[0]?.message).toContain("IMG-LONE");
  });
});

describe("requiredAssetCodes", () => {
  it("gộp video bắt buộc với học liệu của câu bắt buộc học", () => {
    const questions = [question("L1-ERO-001", { cluster: "platform", requiredStudy: true, assetCode: "IMG-BRAND" })];

    expect(requiredAssetCodes(config, questions, 1)).toEqual([
      "VID-START",
      "VID-BRAND",
      "VID-ACTION",
      "VID-CYCLE",
      "IMG-BRAND",
    ]);
  });
});
