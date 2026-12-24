import { describe, expect, it } from "vitest";

import { routeToTags, tagsToRoute } from "./question-routes.js";

describe("question-routes", () => {
  it("route rỗng không có thẻ và dựng lại thành {}", () => {
    expect(routeToTags({})).toEqual([]);
    expect(tagsToRoute([])).toEqual({});
  });

  it("đi và về giữ nguyên thứ tự, bỏ trùng và chuỗi trống", () => {
    const route = { sector_any: ["MAN"], capability_any: ["a", "b", "a", " "] };
    const tags = routeToTags(route);
    expect(tags).toEqual([
      { kind: "sector", code: "MAN", position: 1 },
      { kind: "capability", code: "a", position: 1 },
      { kind: "capability", code: "b", position: 2 },
    ]);
    expect(tagsToRoute(tags)).toEqual({ sector_any: ["MAN"], capability_any: ["a", "b"] });
  });

  it("chỉ có ngành thì hoạt động là mảng rỗng", () => {
    expect(tagsToRoute(routeToTags({ sector_any: ["RET"] }))).toEqual({
      sector_any: ["RET"],
      capability_any: [],
    });
  });
});
