import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { localizedFileUrl } from "../../src/features/learning/lib/asset-url";

describe("localizedFileUrl", () => {
  it("giữ nguyên đường dẫn cho tiếng Việt", () => {
    assert.equal(localizedFileUrl("/api/v1/learning/assets/IMG-A/file", "vi"), "/api/v1/learning/assets/IMG-A/file");
  });

  it("thêm lang cho en, fr, zh", () => {
    for (const locale of ["en", "fr", "zh"] as const) {
      assert.equal(
        localizedFileUrl("/api/v1/learning/assets/IMG-A/file", locale),
        `/api/v1/learning/assets/IMG-A/file?lang=${locale}`,
      );
    }
  });

  it("nối bằng & khi đã có query", () => {
    assert.equal(localizedFileUrl("/f?x=1", "en"), "/f?x=1&lang=en");
  });
});
