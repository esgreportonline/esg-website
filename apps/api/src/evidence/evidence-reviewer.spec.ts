import {
  EVIDENCE_ADMIN_REASONS,
  EVIDENCE_REVIEW_REASONS as SHARED_REASONS,
  EVIDENCE_REVIEW_STATUSES as SHARED_STATUSES,
} from "@esg/shared/node";
import { describe, expect, it } from "vitest";

import {
  EVIDENCE_REVIEW_REASONS,
  EVIDENCE_REVIEW_STATUSES,
} from "../database/schema/index.js";
import { ConcurrencyLimiter } from "./concurrency-limiter.js";
import {
  decideEvidence,
  EvidenceReviewerError,
  type EvidenceVerdict,
} from "./evidence-reviewer.js";
import {
  GeminiEvidenceReviewer,
  parseEvidenceResponse,
} from "./gemini-evidence-reviewer.js";

function reply(value: unknown, finishReason = "STOP") {
  return {
    candidates: [
      { finishReason, content: { parts: [{ text: JSON.stringify(value) }] } },
    ],
  };
}

function reviewer(send: typeof fetch) {
  return new GeminiEvidenceReviewer({
    apiKey: "khoa-bi-mat",
    model: "gemini-3.5-flash-lite",
    baseUrl: "https://gemini.test/",
    fetch: send,
  });
}

const request = {
  questionText: "Doanh nghiệp có chính sách môi trường không?",
  evidenceHint: "Chính sách môi trường đã ban hành",
  mime: "application/pdf",
  data: Buffer.from("%PDF-1.4 thu nghiem"),
};

describe("hằng số khớp với @esg/shared", () => {
  it("trạng thái và lý do kiểm tra minh chứng giống nhau ở schema và shared", () => {
    expect([...EVIDENCE_REVIEW_STATUSES]).toEqual([...SHARED_STATUSES]);
    expect([...EVIDENCE_REVIEW_REASONS]).toEqual(
      SHARED_REASONS.filter(
        (reason) =>
          !(EVIDENCE_ADMIN_REASONS as readonly string[]).includes(reason),
      ),
    );
  });
});

describe("decideEvidence", () => {
  const base: EvidenceVerdict = {
    verdict: "valid",
    confidence: 90,
    reason: null,
    note: "",
  };

  it("hợp lệ khi AI nói hợp lệ", () => {
    expect(decideEvidence(base)).toEqual({ status: "valid", reason: null });
  });

  it("không hợp lệ khi AI chắc chắn từ 60 trở lên", () => {
    expect(
      decideEvidence({
        ...base,
        verdict: "invalid",
        confidence: 60,
        reason: "unrelated",
      }),
    ).toEqual({
      status: "invalid",
      reason: "unrelated",
    });
    expect(
      decideEvidence({
        ...base,
        verdict: "invalid",
        confidence: 95,
        reason: "looks_fabricated",
      }),
    ).toEqual({
      status: "invalid",
      reason: "looks_fabricated",
    });
  });

  it("nghi ngờ nhưng chưa chắc (dưới 60) thì vẫn chấp nhận", () => {
    expect(
      decideEvidence({
        ...base,
        verdict: "invalid",
        confidence: 59,
        reason: "unrelated",
      }),
    ).toEqual({
      status: "valid",
      reason: null,
    });
  });
});

describe("ConcurrencyLimiter", () => {
  it("không chạy quá số tác vụ cho phép cùng lúc", async () => {
    const limiter = new ConcurrencyLimiter(2);
    let active = 0;
    let peak = 0;
    const task = async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 10));
      active -= 1;
    };
    await Promise.all(Array.from({ length: 6 }, () => limiter.run(task)));
    expect(peak).toBe(2);
  });

  it("vẫn nhả chỗ khi tác vụ lỗi", async () => {
    const limiter = new ConcurrencyLimiter(1);
    await expect(
      limiter.run(() => Promise.reject(new Error("lỗi"))),
    ).rejects.toThrow("lỗi");
    expect(await limiter.run(() => Promise.resolve("xong"))).toBe("xong");
  });
});

describe("parseEvidenceResponse", () => {
  it("đọc kết quả hợp lệ", () => {
    expect(
      parseEvidenceResponse(
        reply({
          verdict: "valid",
          confidence: 88.4,
          reason: "none",
          note: "Có chính sách.",
        }),
      ),
    ).toEqual({
      verdict: "valid",
      confidence: 88,
      reason: null,
      note: "Có chính sách.",
    });
  });

  it("đọc kết quả không hợp lệ kèm lý do", () => {
    expect(
      parseEvidenceResponse(
        reply({
          verdict: "invalid",
          confidence: 91,
          reason: "blank_or_unreadable",
          note: "Ảnh trống.",
        }),
      ),
    ).toEqual({
      verdict: "invalid",
      confidence: 91,
      reason: "blank_or_unreadable",
      note: "Ảnh trống.",
    });
  });

  it("không hợp lệ mà thiếu lý do thì dùng unrelated", () => {
    expect(
      parseEvidenceResponse(
        reply({ verdict: "invalid", confidence: 80, reason: "none", note: "" }),
      )?.reason,
    ).toBe("unrelated");
  });

  it("bỏ qua phần suy nghĩ và từ chối kết quả sai dạng hoặc bị cắt", () => {
    expect(
      parseEvidenceResponse(
        reply({ verdict: "maybe", confidence: 50, reason: "none", note: "" }),
      ),
    ).toBeNull();
    expect(
      parseEvidenceResponse(
        reply(
          { verdict: "valid", confidence: 50, reason: "none", note: "" },
          "MAX_TOKENS",
        ),
      ),
    ).toBeNull();
    expect(
      parseEvidenceResponse({
        candidates: [
          {
            finishReason: "STOP",
            content: { parts: [{ text: "không phải JSON" }] },
          },
        ],
      }),
    ).toBeNull();
    expect(parseEvidenceResponse({})).toBeNull();
  });
});

describe("GeminiEvidenceReviewer", () => {
  it("gửi tệp dạng inlineData, khóa qua header và nhận kết quả", async () => {
    let url = "";
    let init: RequestInit | undefined;
    const send: typeof fetch = async (input, options) => {
      url = String(input);
      init = options;
      return Response.json(
        reply({
          verdict: "valid",
          confidence: 90,
          reason: "none",
          note: "Ổn.",
        }),
      );
    };

    const verdict = await reviewer(send).review(request);

    expect(verdict.verdict).toBe("valid");
    expect(url).toBe(
      "https://gemini.test/v1beta/models/gemini-3.5-flash-lite:generateContent",
    );
    expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe(
      "khoa-bi-mat",
    );
    expect(String(init?.body)).not.toContain("khoa-bi-mat");
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    const parts =
      (body["contents"] as { parts: Record<string, unknown>[] }[])[0]?.parts ??
      [];
    expect(parts[1]).toEqual({
      inlineData: {
        mimeType: "application/pdf",
        data: request.data.toString("base64"),
      },
    });
    expect(String(parts[0]?.["text"])).toContain("chính sách môi trường");
  });

  it("mã 429 được báo là hết hạn mức", async () => {
    const send: typeof fetch = async () =>
      Response.json(
        { error: { status: "RESOURCE_EXHAUSTED" } },
        { status: 429 },
      );
    await expect(reviewer(send).review(request)).rejects.toMatchObject({
      quota: true,
    });
  });

  it("lỗi máy chủ, lỗi mạng và kết quả đọc không được đều là lỗi thường", async () => {
    const serverError: typeof fetch = async () =>
      new Response("{}", { status: 503 });
    await expect(reviewer(serverError).review(request)).rejects.toMatchObject({
      quota: false,
    });
    const offline: typeof fetch = async () => {
      throw new TypeError("fetch failed");
    };
    await expect(reviewer(offline).review(request)).rejects.toBeInstanceOf(
      EvidenceReviewerError,
    );
    const garbage: typeof fetch = async () => Response.json({ candidates: [] });
    await expect(reviewer(garbage).review(request)).rejects.toMatchObject({
      quota: false,
    });
  });
});
