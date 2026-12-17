import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { currentHref } from "../../src/features/backoffice/lib/nav";

describe("currentHref", () => {
  it("chọn mục menu khớp dài nhất", () => {
    assert.equal(currentHref("/quan-tri/hoc-tap/thuc-hanh/abc"), "/quan-tri/hoc-tap/thuc-hanh");
    assert.equal(currentHref("/quan-tri/hoc-tap/chung-nhan"), "/quan-tri/hoc-tap/chung-nhan");
  });

  it("trang chi tiết phiên bản vẫn thuộc mục Học và chứng nhận", () => {
    assert.equal(currentHref("/quan-tri/hoc-tap"), "/quan-tri/hoc-tap");
    assert.equal(currentHref("/quan-tri/hoc-tap/01a2822a-1c50"), "/quan-tri/hoc-tap");
  });

  it("đường dẫn ngoài menu không sáng mục nào", () => {
    assert.equal(currentHref("/quan-tri/doi-mat-khau"), null);
  });
});
