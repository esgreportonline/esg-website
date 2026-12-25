import { describe, expect, it } from "vitest";

import { parseByteRange } from "./http-range.js";

describe("parseByteRange", () => {
  it("returns null without a header", () => {
    expect(parseByteRange(undefined, 100)).toBeNull();
  });

  it("reads open, closed and suffix ranges", () => {
    expect(parseByteRange("bytes=0-", 100)).toEqual({ start: 0, end: 99 });
    expect(parseByteRange("bytes=10-19", 100)).toEqual({ start: 10, end: 19 });
    expect(parseByteRange("bytes=90-500", 100)).toEqual({ start: 90, end: 99 });
    expect(parseByteRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
  });

  it("rejects invalid ranges", () => {
    expect(() => parseByteRange("bytes=100-", 100)).toThrow();
    expect(() => parseByteRange("bytes=20-10", 100)).toThrow();
    expect(() => parseByteRange("items=0-1", 100)).toThrow();
    expect(() => parseByteRange("bytes=-", 100)).toThrow();
  });
});
