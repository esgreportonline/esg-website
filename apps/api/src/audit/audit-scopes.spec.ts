import { describe, expect, it } from "vitest";

import { actionLabel } from "./audit-admin.service.js";
import { AUDIT_SCOPES, AUDIT_SCOPE_KEYS } from "./audit-scopes.js";

describe("audit scopes", () => {
  it("mọi mục đều có định nghĩa và có ít nhất một điều kiện lọc", () => {
    for (const key of AUDIT_SCOPE_KEYS) {
      const scope = AUDIT_SCOPES[key];
      expect(scope.entities.length + (scope.actions?.length ?? 0)).toBeGreaterThan(0);
    }
  });

  it("dùng tên tiếng Việt cho hành động đã biết và giữ nguyên mã khi chưa biết", () => {
    expect(actionLabel("post.create")).toBe("Tạo bài viết");
    expect(actionLabel("unknown.action")).toBe("unknown.action");
  });
});
