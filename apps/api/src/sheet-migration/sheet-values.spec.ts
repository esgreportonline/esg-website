import { describe, expect, it } from "vitest";

import { extractDriveId } from "./drive-files.js";
import {
  parseConsent,
  parseContactConsent,
  parseEmail,
  parseHeadcount,
  parseIndustry,
  parseInquiryStatus,
  parseReportPeriod,
  parseSheetTime,
} from "./sheet-values.js";

describe("sheet values", () => {
  it("reads Vietnamese labels from both old and new wording", () => {
    expect(parseIndustry("Xây dựng & bất động sản")).toEqual({ code: "construction", sector: "CON" });
    expect(parseIndustry("Xây dựng và bất động sản")?.sector).toBe("CON");
    expect(parseIndustry("không rõ")).toBeNull();
    expect(parseHeadcount("50 – 199 người")).toBe("50-199");
    expect(parseHeadcount("Từ 500 người")).toBe("gte-500");
    expect(parseReportPeriod("Cả năm")).toBe("full_year");
    expect(parseReportPeriod("Quý 3")).toBe("q3");
    expect(parseInquiryStatus("Mới tiếp nhận")).toBe("new");
  });

  it("maps consent text", () => {
    expect(parseConsent("Đồng ý")).toBe(true);
    expect(parseConsent("Chưa đồng ý")).toBe(false);
    expect(parseContactConsent("Có")).toBe("yes");
    expect(parseContactConsent("")).toBe("unconfirmed");
  });

  it("treats timestamps without a zone as Vietnam time", () => {
    expect(parseSheetTime("03/11/2026 08:00:00")?.toISOString()).toBe("2026-11-03T01:00:00.000Z");
    expect(parseSheetTime("2026-11-03 08:00:00")?.toISOString()).toBe("2026-11-03T01:00:00.000Z");
    expect(parseSheetTime("2026-11-03T01:00:00.000Z")?.toISOString()).toBe("2026-11-03T01:00:00.000Z");
    expect(parseSheetTime("")).toBeNull();
    expect(parseSheetTime("hôm qua")).toBeNull();
  });

  it("validates and lowercases emails", () => {
    expect(parseEmail(" An@Example.COM ")).toBe("an@example.com");
    expect(parseEmail("không phải email")).toBeNull();
  });

  it("extracts Drive ids from links", () => {
    expect(extractDriveId("https://drive.google.com/file/d/ABCDEFGHIJK123/view?usp=sharing")).toBe("ABCDEFGHIJK123");
    expect(extractDriveId("https://drive.google.com/open?id=ABCDEFGHIJK123")).toBe("ABCDEFGHIJK123");
    expect(extractDriveId("ABCDEFGHIJK123")).toBe("ABCDEFGHIJK123");
    expect(extractDriveId("")).toBeNull();
  });
});
