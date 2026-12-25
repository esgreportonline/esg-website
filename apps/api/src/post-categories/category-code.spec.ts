import { describe, expect, it } from "vitest";

import { categorySlug, uniqueCategoryCode } from "./category-code.js";

describe("category code", () => {
  it("turns Vietnamese names into ASCII slugs", () => {
    expect(categorySlug("Giải thưởng & ghi nhận")).toBe("giai-thuong-ghi-nhan");
    expect(categorySlug("Đối tác chiến lược")).toBe("doi-tac-chien-luoc");
    expect(categorySlug("###")).toBe("chuyen-muc");
  });

  it("avoids codes already taken", () => {
    expect(uniqueCategoryCode("Sự kiện", new Set(["su-kien", "su-kien-2"]))).toBe("su-kien-3");
    expect(uniqueCategoryCode("Sự kiện", new Set())).toBe("su-kien");
  });
});
