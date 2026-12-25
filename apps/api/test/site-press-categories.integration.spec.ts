import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { MIGRATIONS_FOLDER, runMigrations } from "../src/database/migrate.js";
import { adminSession } from "./helpers/admin-session.js";
import { createTestApp, resetState, type TestApp } from "./helpers/create-test-app.js";
import { createTemporaryDatabase, type TemporaryDatabase } from "./helpers/test-database.js";

const folders: string[] = [];

function migrationsUpTo(lastTag: string): string {
  const folder = mkdtempSync(join(tmpdir(), "esg-mig-"));
  folders.push(folder);
  cpSync(MIGRATIONS_FOLDER, folder, { recursive: true });
  const journalPath = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as { entries: { tag: string }[] };
  const last = journal.entries.findIndex((entry) => entry.tag === lastTag);
  journal.entries = journal.entries.slice(0, last + 1);
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

const MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 24]),
  Buffer.from("ftypisom", "ascii"),
  Buffer.from([0, 0, 2, 0]),
  Buffer.from("isomiso2", "ascii"),
  Buffer.alloc(200, 7),
]);

describe("chuyển chuyên mục bài đăng sang bảng post_categories", () => {
  let legacy: TemporaryDatabase;

  beforeAll(async () => {
    legacy = await createTemporaryDatabase();
  });

  afterAll(async () => {
    await legacy.drop();
    for (const folder of folders) {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("giữ nguyên chuyên mục mọi bài, thêm chuyên mục tự đặt, bài không có chuyên mục để trống", async () => {
    await runMigrations(legacy.pool, migrationsUpTo("0019_question_route_tags"));
    const insert = async (slug: string, section: string, category: string) =>
      legacy.pool.query(
        "insert into posts (slug, section, category, title, body) values ($1, $2, $3, 't', '{}'::jsonb)",
        [slug, section, category],
      );
    await insert("a", "tin-tuc", "Kiến thức ESG");
    await insert("b", "tin-tuc", "Chuyên đề riêng");
    await insert("c", "thanh-tuu", "Sự kiện");
    await insert("d", "thanh-tuu", "Chuyên đề riêng");
    await insert("e", "tin-tuc", "");

    await runMigrations(legacy.pool);

    const seeded = await legacy.pool.query("select section, name, position from post_categories order by section, position");
    expect(seeded.rows.filter((row) => row.section === "tin-tuc").map((row) => row.name)).toEqual([
      "Giới thiệu ESG Report Online",
      "Kiến thức ESG",
      "Môi trường",
      "Xã hội",
      "Quản trị",
      "Thị trường & chính sách",
      "Chuyên đề riêng",
    ]);
    expect(seeded.rows.filter((row) => row.section === "thanh-tuu").map((row) => row.name)).toEqual([
      "Sự kiện",
      "Dấu mốc",
      "Giải thưởng & ghi nhận",
      "Chuyên đề riêng",
    ]);

    const linked = await legacy.pool.query(
      "select p.slug, c.name, c.section from posts p left join post_categories c on c.id = p.category_id order by p.slug",
    );
    expect(linked.rows).toEqual([
      { slug: "a", name: "Kiến thức ESG", section: "tin-tuc" },
      { slug: "b", name: "Chuyên đề riêng", section: "tin-tuc" },
      { slug: "c", name: "Sự kiện", section: "thanh-tuu" },
      { slug: "d", name: "Chuyên đề riêng", section: "thanh-tuu" },
      { slug: "e", name: null, section: null },
    ]);

    const mode = await legacy.pool.query("select display_mode from featured_client_settings");
    expect(mode.rows).toEqual([{ display_mode: "tabs" }]);
  });
});

describe("chuyên mục, báo chí và chế độ logo qua API", () => {
  let database: TemporaryDatabase;
  let testApp: TestApp;
  let editor: string;

  const api = () => request(testApp.app.getHttpServer());

  beforeAll(async () => {
    const storageDir = await mkdtemp(join(tmpdir(), "esg-press-"));
    database = await createTemporaryDatabase();
    await runMigrations(database.pool);
    testApp = await createTestApp(database.url, { STORAGE_DIR: storageDir });
  });

  afterAll(async () => {
    await testApp.close();
    await database.drop();
  });

  beforeEach(async () => {
    await resetState(database.pool);
    await database.pool.query("delete from post_categories where code like 'chuyen-muc%' or code like 'moi-%' or code like 'test-%'");
    editor = await adminSession(testApp.app, database.pool, "content");
  });

  async function categories() {
    const response = await api().get("/api/v1/admin/post-categories").set("Cookie", editor).expect(200);
    return response.body as Record<
      "thanh-tuu" | "tin-tuc",
      { id: string; code: string; name: string; postCount: number }[]
    >;
  }

  function payload(
    current: Awaited<ReturnType<typeof categories>>,
    patch: Partial<Record<"thanh-tuu" | "tin-tuc", { id?: string; name: string }[]>> = {},
    moves: Record<string, string> = {},
  ) {
    const same = (list: { id: string; name: string }[]) => list.map((item) => ({ id: item.id, name: item.name }));
    return {
      sections: {
        "thanh-tuu": patch["thanh-tuu"] ?? same(current["thanh-tuu"]),
        "tin-tuc": patch["tin-tuc"] ?? same(current["tin-tuc"]),
      },
      moves,
    };
  }

  function postBody(category: string, slug: string) {
    return {
      section: "tin-tuc",
      slug,
      category,
      title: "Bài thử",
      summary: "Tóm tắt",
      coverUrl: "",
      author: "BTV",
      readMinutes: 2,
      publishedAt: "2026-11-01",
      featured: false,
      popular: false,
      spotlight: false,
      status: "published",
      body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Nội dung" }] }] },
    };
  }

  it("chặn người chưa đăng nhập, đọc công khai đúng thứ tự", async () => {
    await api().get("/api/v1/admin/post-categories").expect(401);
    await api().put("/api/v1/admin/post-categories").send({}).expect(401);
    const open = await api().get("/api/v1/post-categories?locale=vi").expect(200);
    expect(open.body["tin-tuc"].map((item: { name: string }) => item.name)).toContain("Kiến thức ESG");
    expect(open.body["tin-tuc"][0].label).toBeNull();
  });

  it("thêm, đổi tên, đổi chỗ và bài tự theo chuyên mục mới", async () => {
    const before = await categories();
    const [first, second, ...rest] = before["tin-tuc"];
    if (first === undefined || second === undefined) {
      throw new Error("Thiếu chuyên mục mẫu");
    }
    await api().post("/api/v1/admin/posts").set("Cookie", editor).send(postBody(first.name, "bai-1")).expect(201);

    const swapped = [
      { id: second.id, name: first.name },
      { id: first.id, name: second.name },
      ...rest.map((item) => ({ id: item.id, name: item.name })),
      { name: "Chuyên đề mới" },
    ];
    const saved = await api()
      .put("/api/v1/admin/post-categories")
      .set("Cookie", editor)
      .send(payload(before, { "tin-tuc": swapped }))
      .expect(200);
    const names = (saved.body["tin-tuc"] as { name: string }[]).map((item) => item.name);
    expect(names[0]).toBe(first.name);
    expect(names[1]).toBe(second.name);
    expect(names.at(-1)).toBe("Chuyên đề mới");
    expect(saved.body["tin-tuc"].at(-1).code).toBe("chuyen-de-moi");

    const read = await api().get("/api/v1/posts/tin-tuc/bai-1?locale=vi").expect(200);
    expect(read.body.category).toBe(second.name);
    expect(read.body.categoryCode).toBe(first.code);

    await api().post("/api/v1/admin/posts").set("Cookie", editor).send(postBody("Chuyên đề mới", "bai-2")).expect(201);
    await api().post("/api/v1/admin/posts").set("Cookie", editor).send(postBody("Không có", "bai-3")).expect(400);
  });

  it("xóa chuyên mục đang có bài phải chọn nơi chuyển, không mất bài nào", async () => {
    const before = await categories();
    const [first, second] = before["tin-tuc"];
    if (first === undefined || second === undefined) {
      throw new Error("Thiếu chuyên mục mẫu");
    }
    await api().post("/api/v1/admin/posts").set("Cookie", editor).send(postBody(first.name, "bai-1")).expect(201);
    const counted = await categories();
    expect(counted["tin-tuc"].find((item) => item.id === first.id)?.postCount).toBe(1);
    expect(counted["tin-tuc"].find((item) => item.id === second.id)?.postCount).toBe(0);
    const without = before["tin-tuc"].slice(1).map((item) => ({ id: item.id, name: item.name }));

    const blocked = await api()
      .put("/api/v1/admin/post-categories")
      .set("Cookie", editor)
      .send(payload(before, { "tin-tuc": without }))
      .expect(409);
    expect(blocked.body.error.code).toBe("post_category_in_use");
    expect((await categories())["tin-tuc"]).toHaveLength(before["tin-tuc"].length);

    await api()
      .put("/api/v1/admin/post-categories")
      .set("Cookie", editor)
      .send(payload(before, { "tin-tuc": without }, { [first.id]: second.id }))
      .expect(200);
    const read = await api().get("/api/v1/posts/tin-tuc/bai-1?locale=vi").expect(200);
    expect(read.body.category).toBe(second.name);

    const wrongTarget = await api()
      .put("/api/v1/admin/post-categories")
      .set("Cookie", editor)
      .send(
        payload(
          await categories(),
          { "tin-tuc": (await categories())["tin-tuc"].filter((item) => item.id !== second.id).map((item) => ({ id: item.id, name: item.name })) },
          { [second.id]: first.id },
        ),
      )
      .expect(409);
    expect(wrongTarget.body.error.code).toBe("post_category_in_use");
  });

  it("từ chối tên trùng và mục rỗng", async () => {
    const before = await categories();
    const duplicate = await api()
      .put("/api/v1/admin/post-categories")
      .set("Cookie", editor)
      .send(payload(before, { "thanh-tuu": [{ name: "A" }, { name: "a" }] }))
      .expect(400);
    expect(duplicate.body.error.code).toBe("invalid_post_categories");
    await api()
      .put("/api/v1/admin/post-categories")
      .set("Cookie", editor)
      .send(payload(before, { "thanh-tuu": [] }))
      .expect(400);
  });

  it("lưu báo chí với video tải lên, video dán link và bài báo; phát video theo Range", async () => {
    await api().put("/api/v1/admin/press").send({ items: [] }).expect(401);
    const upload = await api()
      .post("/api/v1/admin/upload/video")
      .set("Cookie", editor)
      .attach("video", MP4, { filename: "phong-van.mp4" })
      .expect(201);
    await api()
      .post("/api/v1/admin/upload/video")
      .set("Cookie", editor)
      .attach("video", Buffer.from("not a video"), { filename: "x.mp4" })
      .expect(400);

    const items = [
      { id: "v1", kind: "video", title: "Phỏng vấn", source: "HTV9", description: "Mô tả", videoUrl: upload.body.url, videoLink: "" },
      { id: "v2", kind: "video", title: "Link", source: "", description: "", videoUrl: "", videoLink: "https://youtu.be/dQw4w9WgXcQ" },
      { id: "a1", kind: "article", title: "Bài", source: "Fili", description: "", url: "https://fili.vn/bai" },
    ];
    await api().put("/api/v1/admin/press").set("Cookie", editor).send({ items }).expect(200);

    const bad = await api()
      .put("/api/v1/admin/press")
      .set("Cookie", editor)
      .send({ items: [{ ...items[1], videoLink: "https://example.com/x" }] })
      .expect(400);
    expect(bad.body.error.code).toBe("invalid_press");

    const open = await api().get("/api/v1/press?locale=vi").expect(200);
    expect(open.body.items.map((item: { id: string }) => item.id)).toEqual(["v1", "v2", "a1"]);

    const full = await api().get(upload.body.url).expect(200);
    expect(full.headers["accept-ranges"]).toBe("bytes");
    expect(full.headers["content-type"]).toContain("video/mp4");
    const part = await api().get(upload.body.url).set("Range", "bytes=0-9").expect(206);
    expect(part.headers["content-range"]).toBe(`bytes 0-9/${MP4.length}`);
    expect(part.body).toHaveLength(10);
    await api().get(upload.body.url).set("Range", `bytes=${MP4.length + 5}-`).expect(416);

    await api().put("/api/v1/admin/press").set("Cookie", editor).send({ items: items.slice(1) }).expect(200);
    const state = await database.pool.query("select deleted_at is not null as deleted from files where id = $1", [upload.body.id]);
    expect(state.rows[0]?.deleted).toBe(true);
  });

  it("lưu và đọc chế độ hiển thị logo", async () => {
    const config = {
      displayMode: "all",
      tabs: [{ id: "giao-duc", name: "Giáo dục", logos: [] }],
    };
    await api().put("/api/v1/admin/featured-clients").set("Cookie", editor).send(config).expect(200);
    const open = await api().get("/api/v1/featured-clients?locale=vi").expect(200);
    expect(open.body.displayMode).toBe("all");

    const legacyShape = { tabs: [{ id: "giao-duc", name: "Giáo dục", logos: [] }] };
    await api().put("/api/v1/admin/featured-clients").set("Cookie", editor).send(legacyShape).expect(200);
    const back = await api().get("/api/v1/featured-clients?locale=vi").expect(200);
    expect(back.body.displayMode).toBe("tabs");
  });
});
