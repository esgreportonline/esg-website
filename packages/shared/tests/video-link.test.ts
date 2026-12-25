import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseVideoLink, pressInputSchema } from "../src/index";

describe("parseVideoLink", () => {
  it("accepts common YouTube link shapes", () => {
    const id = "dQw4w9WgXcQ";
    for (const link of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}?si=abc`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://m.youtube.com/watch?v=${id}&t=10s`,
      `youtube.com/watch?v=${id}`,
    ]) {
      const parsed = parseVideoLink(link);
      assert.equal(parsed?.provider, "youtube", link);
      assert.equal(parsed?.embedUrl, `https://www.youtube-nocookie.com/embed/${id}?rel=0`);
    }
  });

  it("accepts Vimeo and Facebook links", () => {
    assert.equal(parseVideoLink("https://vimeo.com/123456789")?.embedUrl, "https://player.vimeo.com/video/123456789");
    const facebook = parseVideoLink("https://www.facebook.com/htv9/videos/123456789/");
    assert.equal(facebook?.provider, "facebook");
    assert.ok(facebook?.embedUrl.startsWith("https://www.facebook.com/plugins/video.php?href="));
    assert.equal(parseVideoLink("https://fb.watch/abcDEF123/")?.provider, "facebook");
  });

  it("rejects unsupported or malformed links", () => {
    for (const link of [
      "",
      "not a link",
      "https://evil.example/watch?v=dQw4w9WgXcQ",
      "https://www.youtube.com/watch?v=short",
      "https://www.youtube.com/@channel",
      "https://vimeo.com/channels/staffpicks",
      "https://www.facebook.com/htv9",
      "javascript:alert(1)",
    ]) {
      assert.equal(parseVideoLink(link), null, link);
    }
  });
});

describe("pressInputSchema", () => {
  const base = { title: "Tiêu đề", source: "HTV9", description: "" };

  it("requires exactly one video source", () => {
    const both = pressInputSchema.safeParse({
      items: [
        { ...base, id: "a", kind: "video", videoUrl: "/api/v1/files/00000000-0000-4000-8000-000000000000", videoLink: "https://youtu.be/dQw4w9WgXcQ" },
      ],
    });
    const none = pressInputSchema.safeParse({ items: [{ ...base, id: "a", kind: "video", videoUrl: "", videoLink: "" }] });
    const link = pressInputSchema.safeParse({
      items: [{ ...base, id: "a", kind: "video", videoUrl: "", videoLink: "https://youtu.be/dQw4w9WgXcQ" }],
    });
    assert.equal(both.success, false);
    assert.equal(none.success, false);
    assert.equal(link.success, true);
  });

  it("validates article links and duplicate ids", () => {
    const bad = pressInputSchema.safeParse({ items: [{ ...base, id: "a", kind: "article", url: "http://x.vn/a" }] });
    const duplicate = pressInputSchema.safeParse({
      items: [
        { ...base, id: "a", kind: "article", url: "https://x.vn/a" },
        { ...base, id: "a", kind: "article", url: "https://x.vn/b" },
      ],
    });
    assert.equal(bad.success, false);
    assert.equal(duplicate.success, false);
  });
});
