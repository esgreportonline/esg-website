import { describe, expect, it } from "vitest";

import {
  EvidenceReviewerError,
  type EvidenceReviewer,
  type EvidenceReviewRequest,
  type EvidenceVerdict,
} from "./evidence-reviewer.js";
import { ModelChainReviewer } from "./model-chain-reviewer.js";

const REQUEST: EvidenceReviewRequest = {
  questionText: "Câu hỏi",
  evidenceHint: null,
  data: Buffer.from("x"),
  mime: "application/pdf",
};

const VERDICT: EvidenceVerdict = {
  verdict: "valid",
  confidence: 90,
  reason: null,
  note: "Ổn.",
};

class Clock {
  time = 1_000_000;
  readonly sleeps: number[] = [];
  now = (): number => this.time;
  sleep = (ms: number): Promise<void> => {
    this.sleeps.push(ms);
    this.time += ms;
    return Promise.resolve();
  };
}

function build(
  models: string[],
  spacingMs: number,
  behaviour: Record<string, () => Promise<EvidenceVerdict>>,
  clock: Clock,
  calls: string[],
): ModelChainReviewer {
  return new ModelChainReviewer({
    readSettings: () => Promise.resolve({ models, spacingMs }),
    createReviewer: (model): EvidenceReviewer => ({
      model,
      review: () => {
        calls.push(model);
        return (behaviour[model] ?? (() => Promise.resolve(VERDICT)))();
      },
    }),
    now: clock.now,
    sleep: clock.sleep,
  });
}

const quota = (): Promise<EvidenceVerdict> =>
  Promise.reject(new EvidenceReviewerError("429", true));

describe("ModelChainReviewer", () => {
  it("dùng model đầu tiên và ghi tên model vào kết quả", async () => {
    const clock = new Clock();
    const calls: string[] = [];
    const chain = build(["a", "b"], 0, {}, clock, calls);

    const verdict = await chain.review(REQUEST);

    expect(verdict.model).toBe("a");
    expect(calls).toEqual(["a"]);
  });

  it("hết hạn mức ở model đầu thì chuyển sang model kế tiếp rồi nghỉ model đó", async () => {
    const clock = new Clock();
    const calls: string[] = [];
    const chain = build(["a", "b"], 0, { a: quota }, clock, calls);

    const first = await chain.review(REQUEST);
    const second = await chain.review(REQUEST);

    expect(first.model).toBe("b");
    expect(second.model).toBe("b");
    expect(calls).toEqual(["a", "b", "b"]);
  });

  it("model nghỉ xong được dùng lại", async () => {
    const clock = new Clock();
    const calls: string[] = [];
    let failing = true;
    const chain = build(
      ["a", "b"],
      0,
      { a: () => (failing ? quota() : Promise.resolve(VERDICT)) },
      clock,
      calls,
    );

    await chain.review(REQUEST);
    failing = false;
    clock.time += 61_000;
    const verdict = await chain.review(REQUEST);

    expect(verdict.model).toBe("a");
  });

  it("giãn nhịp giữa hai lần gọi cùng một model", async () => {
    const clock = new Clock();
    const calls: string[] = [];
    const chain = build(["a"], 4500, {}, clock, calls);

    await chain.review(REQUEST);
    await chain.review(REQUEST);

    expect(clock.sleeps).toEqual([4500]);
  });

  it("có hai model thì luân phiên để không phải chờ", async () => {
    const clock = new Clock();
    const calls: string[] = [];
    const chain = build(["a", "b"], 4500, {}, clock, calls);

    await chain.review(REQUEST);
    await chain.review(REQUEST);

    expect(calls).toEqual(["a", "b"]);
    expect(clock.sleeps).toEqual([]);
  });

  it("tất cả model hết hạn mức lâu hơn thời gian chờ tối đa thì báo hết hạn mức", async () => {
    const clock = new Clock();
    const calls: string[] = [];
    const chain = build(["a"], 0, { a: quota }, clock, calls);

    const error = await chain.review({ ...REQUEST, maxWaitMs: 10_000 }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(EvidenceReviewerError);
    expect((error as EvidenceReviewerError).quota).toBe(true);
    expect(calls).toEqual(["a"]);
  });

  it("lỗi không phải hạn mức thì ném ngay, không đổi model", async () => {
    const clock = new Clock();
    const calls: string[] = [];
    const chain = build(
      ["a", "b"],
      0,
      { a: () => Promise.reject(new EvidenceReviewerError("503")) },
      clock,
      calls,
    );

    await expect(chain.review(REQUEST)).rejects.toThrow("503");
    expect(calls).toEqual(["a"]);
  });

  it("danh sách model rỗng thì báo lỗi cấu hình", async () => {
    const clock = new Clock();
    const chain = build([], 0, {}, clock, []);

    await expect(chain.review(REQUEST)).rejects.toThrow("Chưa cấu hình");
  });
});
