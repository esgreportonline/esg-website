import { describe, expect, it } from "vitest";

import {
  creditActive,
  creditBudget,
  creditVideo,
  intervalsLength,
  mergeIntervals,
  readCompleted,
  videoCompleted,
} from "./progress.js";

describe("mergeIntervals", () => {
  it("gộp đoạn chồng và sát nhau, bỏ đoạn rỗng", () => {
    expect(mergeIntervals([[10, 20], [0, 5], [5.02, 9], [19, 30], [40, 40]])).toEqual([
      [0, 9],
      [10, 30],
    ]);
  });

  it("giữ riêng đoạn cách xa nhau", () => {
    const merged = mergeIntervals([[0, 5], [20, 25]]);
    expect(merged).toEqual([[0, 5], [20, 25]]);
    expect(intervalsLength(merged)).toBe(10);
  });
});

describe("creditBudget", () => {
  const now = new Date("2026-12-13T10:00:30.000Z");

  it("không có mốc trước thì không cộng", () => {
    expect(creditBudget(null, now)).toBe(0);
  });

  it("bằng thời gian thực đã trôi cộng dung sai", () => {
    expect(creditBudget(new Date("2026-12-13T10:00:00.000Z"), now)).toBe(32);
  });

  it("có trần mỗi lần gửi", () => {
    expect(creditBudget(new Date("2026-12-13T08:00:00.000Z"), now)).toBe(60);
  });
});

describe("creditVideo", () => {
  it("xem đủ 60 giây thì hoàn thành", () => {
    const result = creditVideo([], [{ start: 0, end: 30, rate: 1 }, { start: 30, end: 60, rate: 1 }], 60, 1, 62);

    expect(result.credited).toBe(60);
    expect(videoCompleted(intervalsLength(result.intervals), 60, 1)).toBe(true);
  });

  it("tua nhanh vượt thời gian thực chỉ được cộng theo ngân sách", () => {
    const result = creditVideo([], [{ start: 0, end: 60, rate: 1 }], 60, 1, 5);

    expect(result.credited).toBe(5);
    expect(videoCompleted(intervalsLength(result.intervals), 60, 1)).toBe(false);
  });

  it("từ chối tốc độ trên mức tối đa", () => {
    const result = creditVideo([], [{ start: 0, end: 30, rate: 2 }], 60, 1, 60);

    expect(result.credited).toBe(0);
    expect(result.rejected).toBe(1);
  });

  it("phát lặp đoạn đã xem không tăng độ phủ duy nhất", () => {
    const first = creditVideo([], [{ start: 0, end: 20, rate: 1 }], 60, 1, 22);
    const again = creditVideo(first.intervals, [{ start: 0, end: 20, rate: 1 }], 60, 1, 22);

    expect(intervalsLength(again.intervals)).toBe(20);
  });

  it("cắt đoạn vượt thời lượng video", () => {
    const result = creditVideo([], [{ start: 55, end: 90, rate: 1 }], 60, 1, 60);

    expect(intervalsLength(result.intervals)).toBe(5);
  });
});

describe("đọc ảnh", () => {
  it("giới hạn giây cộng theo ngân sách", () => {
    expect(creditActive(30, 12)).toBe(12);
    expect(creditActive(-3, 12)).toBe(0);
  });

  it("đạt khi đủ giây hoạt động", () => {
    expect(readCompleted(44.9, 45)).toBe(false);
    expect(readCompleted(45, 45)).toBe(true);
  });
});
