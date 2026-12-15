import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { encodeQr, qrPath } from "../../src/features/learning/lib/qr";

describe("encodeQr", () => {
  it("picks the smallest version that fits", () => {
    assert.equal(encodeQr("HELLO").length, 21);
    assert.equal(encodeQr("https://esgreportonline.com/verify/ERO-L1-2026-000001").length, 33);
  });

  it("draws the three finder patterns", () => {
    const modules = encodeQr("https://esgreportonline.com/verify/ERO-L1-2026-000001");
    const size = modules.length;
    for (const [x, y] of [
      [0, 0],
      [size - 7, 0],
      [0, size - 7],
    ] as const) {
      assert.equal(modules[y]?.[x], true);
      assert.equal(modules[y + 3]?.[x + 3], true);
      assert.equal(modules[y + 1]?.[x + 1], false);
    }
  });

  it("rejects text that is too long", () => {
    assert.throws(() => encodeQr("x".repeat(400)));
  });

  it("describes dark runs as a path", () => {
    assert.equal(qrPath([[true, true, false, true]]), "M0 0h2v1h-2zM3 0h1v1h-1z");
  });
});
