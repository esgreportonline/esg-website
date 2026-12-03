import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatExportTime } from "../../src/features/my-reports/lib/format-export-time";

describe("formatExportTime", () => {
  it("formats an ISO timestamp from the API in Vietnam time", () => {
    const text = formatExportTime("2026-12-03T00:34:06.508Z", "vi");
    assert.ok(!text.includes("T00:34"));
    assert.ok(text.includes("07:34"));
  });

  it("still formats the legacy sheet timestamp", () => {
    const text = formatExportTime("2026-12-03 07:34:06", "vi");
    assert.ok(text.includes("07:34"));
  });

  it("returns unparseable text unchanged", () => {
    assert.equal(formatExportTime("không rõ", "vi"), "không rõ");
  });
});
