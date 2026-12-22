import { describe, expect, it } from "vitest";
import {
  collectReferenceTexts,
  referenceLogoIds,
  referenceStandardsDisplaySchema,
  referenceStandardsInputSchema,
} from "@esg/shared/node";

const standard = (id: string, logoUrl = "") => ({
  id,
  name: id.toUpperCase(),
  subtitle: "",
  description: "Mô tả",
  logoUrl,
  overview: "",
  scope: "",
  benefits: "",
  links: [],
});

const groups = {
  E: { ids: [], extra: "ISO 14001" },
  S: { ids: [], extra: "" },
  G: { ids: [], extra: "" },
};

describe("referenceStandardsInputSchema", () => {
  it("accepts a valid configuration", () => {
    const result = referenceStandardsInputSchema.safeParse({
      standards: [standard("gri"), standard("oecd")],
      general: ["gri"],
      strip: ["gri", "oecd"],
      groups: { ...groups, E: { ids: ["oecd"], extra: "ISO 14001" } },
    });
    expect(result.success).toBe(true);
  });

  it("does not cap the number of standards or placed logos", () => {
    const ids = Array.from({ length: 60 }, (_, index) => `std-${index}`);
    const result = referenceStandardsInputSchema.safeParse({
      standards: ids.map((id) => standard(id)),
      general: ids,
      strip: ids,
      groups: { ...groups, E: { ids, extra: "" } },
    });
    expect(result.success).toBe(true);
  });

  it("rejects placements that point to a missing standard", () => {
    const result = referenceStandardsInputSchema.safeParse({
      standards: [standard("gri")],
      general: ["missing"],
      strip: [],
      groups,
    });
    expect(result.success).toBe(false);
  });

  it("rejects duplicate ids and duplicated placements", () => {
    expect(
      referenceStandardsInputSchema.safeParse({
        standards: [standard("gri"), standard("gri")],
        general: [],
        strip: [],
        groups,
      }).success,
    ).toBe(false);
    expect(
      referenceStandardsInputSchema.safeParse({
        standards: [standard("gri")],
        general: ["gri", "gri"],
        strip: [],
        groups,
      }).success,
    ).toBe(false);
  });

  it("rejects external logo hosts over http and non-https links", () => {
    expect(
      referenceStandardsInputSchema.safeParse({
        standards: [standard("gri", "http://example.com/a.png")],
        general: [],
        strip: [],
        groups,
      }).success,
    ).toBe(false);
    expect(
      referenceStandardsInputSchema.safeParse({
        standards: [{ ...standard("gri"), links: [{ label: "x", url: "javascript:alert(1)" }] }],
        general: [],
        strip: [],
        groups,
      }).success,
    ).toBe(false);
  });

  it("collects translatable texts and internal logo ids", () => {
    const config = referenceStandardsInputSchema.parse({
      standards: [standard("gri", "/api/v1/files/01a28d1e-7366-7760-a1e4-853ceac84a4e")],
      general: [],
      strip: [],
      groups,
    });
    expect(collectReferenceTexts(config)).toEqual(["Mô tả", "ISO 14001"]);
    expect(referenceLogoIds(config)).toEqual(["01a28d1e-7366-7760-a1e4-853ceac84a4e"]);
  });

  it("keeps translated texts longer than the admin limits readable on the site", () => {
    const longer = { ...standard("gri"), description: "x".repeat(140), subtitle: "y".repeat(130) };
    const config = { standards: [longer], general: ["gri"], strip: [], groups: { ...groups, E: { ids: [], extra: "z".repeat(200) } } };
    expect(referenceStandardsInputSchema.safeParse(config).success).toBe(false);
    expect(referenceStandardsDisplaySchema.safeParse(config).success).toBe(true);
  });
});
