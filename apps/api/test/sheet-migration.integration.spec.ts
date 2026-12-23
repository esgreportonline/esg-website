import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { AppEnv } from "../src/config/env.schema.js";
import { createDatabase, type Database } from "../src/database/client.js";
import { runMigrations } from "../src/database/migrate.js";
import { StorageService } from "../src/files/storage.service.js";
import { importQuestionBank } from "../src/question-bank/import-question-bank.js";
import { QUESTION_BANK_XLSX } from "../src/question-bank/question-bank-fixture.js";
import {
  migrateSheet,
  type MigrationReport,
} from "../src/sheet-migration/migrate-sheet.js";
import { hashText } from "../src/translation/hash.js";
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from "./helpers/test-database.js";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n");
const DOCX = Buffer.concat([
  Buffer.from([0x50, 0x4b, 0x03, 0x04]),
  Buffer.from("word/document.xml"),
]);
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("png-body"),
]);

const SNAPSHOT = JSON.stringify({
  version: 1,
  savedAt: "2026-01-01T00:00:00.000Z",
  locale: "vi",
  company: { name: "Công ty Một" },
  answers: {},
  activeGroupId: null,
  plan: { tasks: [], goal: "", resources: "", reviewCycle: "" },
  theme: null,
});

const SOURCE_TEXT = "Doanh nghiệp tham gia";

let database: TemporaryDatabase;
let db: Database;
let workDir: string;
let storageDir: string;
let driveDir: string;
let workbookPath: string;
let storage: StorageService;

function addTable(
  workbook: ExcelJS.Workbook,
  name: string,
  headers: string[],
  rows: string[][],
): void {
  const sheet = workbook.addWorksheet(name);
  sheet.addRow(headers);
  for (const row of rows) {
    sheet.addRow(row);
  }
}

async function buildWorkbook(): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  addTable(
    workbook,
    "Data khách hàng",
    [
      "Mã báo cáo",
      "Ngày tạo",
      "Trạng thái hồ sơ",
      "Doanh nghiệp",
      "Mã số thuế",
      "Lĩnh vực",
      "Quy mô nhân sự",
      "Địa chỉ",
      "Năm báo cáo",
      "Kỳ báo cáo",
      "Phạm vi báo cáo",
      "Người liên hệ",
      "Email",
      "Điện thoại",
      "Nhu cầu tư vấn",
      "Nhu cầu thẩm định",
      "Đồng ý kết nối B2B",
      "Đồng ý tổng hợp dữ liệu",
      "Link hồ sơ bảo mật",
      "Cột lạ",
    ],
    [
      [
        "ESG-20261101-ABCD",
        "01/11/2026 09:30:00",
        "Bản nháp",
        "Công ty Một",
        "0100000001",
        "Sản xuất",
        "50 – 199 người",
        "1 Lê Lợi",
        "2025",
        "Cả năm",
        "",
        "An",
        "an@example.com",
        "0900000001",
        "",
        "",
        "Đồng ý",
        "Chưa đồng ý",
        "https://drive.google.com/file/d/LOGOID123456789/view",
        "x",
      ],
      [
        "ESG-20261102-WXYZ",
        "02/11/2026 10:00:00",
        "Bản nháp",
        "Công ty Hai",
        "",
        "Dịch vụ",
        "Dưới 10 người",
        "2 Lê Lợi",
        "2025",
        "Quý 1",
        "",
        "",
        "",
        "",
        "",
        "",
        "Chưa đồng ý",
        "Đồng ý",
        "",
        "",
      ],
      [
        "SAI-MA",
        "02/11/2026 10:00:00",
        "",
        "Công ty Ba",
        "",
        "Dịch vụ",
        "Dưới 10 người",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
      ],
    ],
  );
  addTable(
    workbook,
    "Báo cáo đã xuất",
    [
      "Mã lần xuất",
      "Mã báo cáo",
      "Thời gian",
      "Ngôn ngữ",
      "Trạng thái",
      "Doanh nghiệp",
      "Giao diện",
      "Id file PDF",
      "Id file Word",
      "Tên file PDF",
      "Tên file Word",
      "Link file PDF",
      "Link file Word",
      "Email đã xác thực",
    ],
    [
      [
        "RX-20261103-AAAAAA",
        "ESG-20261101-ABCD",
        "03/11/2026 08:00:00",
        "vi",
        "Đầy đủ",
        "Công ty Một",
        "Mặc định",
        "PDFID12345678",
        "DOCXID1234567",
        "bao-cao.pdf",
        "bao-cao.docx",
        "",
        "",
        "An@Example.com",
      ],
      [
        "RX-20261103-BBBBBB",
        "ESG-20261102-WXYZ",
        "03/11/2026 09:00:00",
        "vi",
        "Bản nháp",
        "Công ty Hai",
        "Mặc định",
        "MISSINGID12345",
        "",
        "mat.pdf",
        "",
        "",
        "",
        "",
      ],
      [
        "RX-20261103-CCCCCC",
        "ESG-20261102-WXYZ",
        "03/11/2026 09:30:00",
        "vi",
        "Bản nháp",
        "Công ty Hai",
        "Mặc định",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
      ],
    ],
  );
  const half = Math.floor(SNAPSHOT.length / 2);
  addTable(
    workbook,
    "Nội dung khảo sát",
    ["Mã lần xuất", "Phần", "Nội dung"],
    [
      ["RX-20261103-AAAAAA", "2", SNAPSHOT.slice(half)],
      ["RX-20261103-AAAAAA", "1", SNAPSHOT.slice(0, half)],
      ["RX-20261103-BBBBBB", "1", SNAPSHOT],
      ["RX-20261103-CCCCCC", "1", "{hỏng"],
    ],
  );
  addTable(
    workbook,
    "Đăng ký Tư vấn & Kiểm định",
    [
      "Mã yêu cầu",
      "Loại yêu cầu",
      "Thời gian gửi",
      "Trạng thái xử lý",
      "Mức ưu tiên",
      "Nguồn gửi",
      "Đồng ý liên hệ",
      "Thời điểm đồng ý",
      "Phiên bản form",
      "Tên doanh nghiệp",
      "Thông tin / nhu cầu",
      "Quy mô nhân sự",
      "Ngành nghề",
      "Số điện thoại",
      "Email",
    ],
    [
      [
        "TV-20261104-AAAA",
        "Tư vấn",
        "04/11/2026 07:00:00",
        "Đang liên hệ",
        "Cao",
        "Website",
        "Có",
        "04/11/2026 07:00:00",
        "v1",
        "Công ty Một",
        "Cần tư vấn",
        "10 – 49 người",
        "Dịch vụ",
        "0900000002",
        "a@example.com",
      ],
      [
        "XX-20261104-BBBB",
        "Khác",
        "04/11/2026 07:00:00",
        "",
        "",
        "",
        "",
        "",
        "",
        "Công ty Hai",
        "",
        "",
        "",
        "0900000003",
        "",
      ],
    ],
  );
  addTable(
    workbook,
    "Góp ý",
    [
      "Mã góp ý",
      "Thời gian gửi",
      "Ý kiến",
      "Email",
      "Đã gửi email mời góp ý",
      "Nguồn gửi",
      "Phiên bản form",
    ],
    [
      [
        "GY-20261105-AAAA",
        "05/11/2026 07:00:00",
        "Rất tốt",
        "gy@example.com",
        "Có",
        "Website",
        "v1",
      ],
    ],
  );
  addTable(
    workbook,
    "Số liệu thành tựu",
    ["Thứ tự", "Giá trị", "Nhãn"],
    [
      ["2", "50+", "Báo cáo"],
      ["1", "120+", SOURCE_TEXT],
    ],
  );
  addTable(
    workbook,
    "Bản dịch",
    [
      "Mã băm",
      "Chữ gốc (vi)",
      "en",
      "fr",
      "zh",
      "en (sửa tay)",
      "fr (sửa tay)",
      "zh (sửa tay)",
      "Cập nhật lúc",
    ],
    [
      [
        hashText(SOURCE_TEXT),
        SOURCE_TEXT,
        "Participating businesses",
        "",
        "",
        "Companies taking part",
        "",
        "",
        "06/11/2026 07:00:00",
      ],
      ["không-hợp-lệ", "x", "y", "", "", "", "", "", ""],
    ],
  );
  const postBody = (src: string) =>
    JSON.stringify({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Nội dung bài" }],
        },
        {
          type: "image",
          attrs: { src, alt: "Ảnh", caption: "", align: "center", width: 100 },
        },
      ],
    });
  addTable(
    workbook,
    "Bài viết",
    [
      "Mã bài",
      "Mục",
      "Slug",
      "Chuyên mục",
      "Tiêu đề",
      "Tóm tắt",
      "Ảnh bìa",
      "Tác giả",
      "Phút đọc",
      "Ngày đăng",
      "Nổi bật",
      "Đọc nhiều",
      "Chuyên đề",
      "Trạng thái",
      "Nội dung (JSON)",
      "Lượt tim",
      "Cập nhật lúc",
    ],
    [
      [
        "P-20261119-AAAA",
        "tin-tuc",
        "bai-mot",
        "Kiến thức ESG",
        "Bài một",
        "Tóm tắt một",
        "https://lh3.googleusercontent.com/d/POSTCOVER1234567=w1600",
        "Ban biên tập",
        "5",
        "2026-11-19",
        "Có",
        "",
        "Có",
        "Đã đăng",
        postBody("https://lh3.googleusercontent.com/d/POSTBODY12345678=w1600"),
        "7",
        "2026-11-19 18:31:29",
      ],
      [
        "P-20261119-BBBB",
        "thanh-tuu",
        "bai-hai",
        "Thành tựu",
        "Bài hai",
        "Tóm tắt hai",
        "https://lh3.googleusercontent.com/d/MISSING123456789=w1600",
        "Ban biên tập",
        "4",
        "2026-11-20",
        "",
        "",
        "",
        "Nháp",
        postBody("https://example.com/anh.png"),
        "",
        "",
      ],
      [
        "P-20261119-CCCC",
        "tin-tuc",
        "bai-ba",
        "Kiến thức ESG",
        "Bài ba",
        "Tóm tắt ba",
        "",
        "Ban biên tập",
        "4",
        "2026-11-20",
        "",
        "",
        "",
        "Trạng thái lạ",
        postBody("https://example.com/anh.png"),
        "",
        "",
      ],
    ],
  );
  await workbook.xlsx.writeFile(workbookPath);
}

async function count(table: string): Promise<number> {
  const result = await database.pool.query<{ count: string }>(
    `select count(*) from ${table}`,
  );
  return Number(result.rows[0]?.count ?? 0);
}

function options(dryRun: boolean, allowMissingFiles = false) {
  return { workbookPath, driveDir, dryRun, allowMissingFiles, storage };
}

function tab(report: MigrationReport, name: string) {
  const found = report.tabs.find((item) => item.tab === name);
  if (found === undefined) {
    throw new Error(`Thiếu kết quả tab ${name}`);
  }
  return found;
}

async function storedFileCount(): Promise<number> {
  if (!existsSync(storageDir)) {
    return 0;
  }
  let total = 0;
  for (const year of await readdir(storageDir)) {
    for (const month of await readdir(join(storageDir, year))) {
      total += (await readdir(join(storageDir, year, month))).length;
    }
  }
  return total;
}

beforeAll(async () => {
  database = await createTemporaryDatabase();
  await runMigrations(database.pool);
  db = createDatabase(database.pool);
  await importQuestionBank(db, { source: QUESTION_BANK_XLSX, publish: true });
  workDir = await mkdtemp(join(tmpdir(), "esg-sheet-"));
  storageDir = join(workDir, "storage");
  driveDir = join(workDir, "drive");
  await mkdir(join(driveDir, "con"), { recursive: true });
  await writeFile(join(driveDir, "LOGOID123456789.png"), PNG);
  await writeFile(join(driveDir, "POSTCOVER1234567.png"), PNG);
  await writeFile(join(driveDir, "con", "POSTBODY12345678.png"), PNG);
  await writeFile(join(driveDir, "con", "PDFID12345678.pdf"), PDF);
  await writeFile(join(driveDir, "con", "bao-cao.docx"), DOCX);
  workbookPath = join(workDir, "sheet.xlsx");
  await buildWorkbook();
  storage = new StorageService({ STORAGE_DIR: storageDir } as AppEnv);
});

afterAll(async () => {
  await database.drop();
  await rm(workDir, { recursive: true, force: true });
});

describe("migrateSheet", () => {
  it("dry run reports counts but writes nothing", async () => {
    const report = await migrateSheet(db, options(true));
    expect(tab(report, "Data khách hàng")).toMatchObject({
      read: 3,
      imported: 2,
      rejected: 1,
    });
    expect(tab(report, "Báo cáo đã xuất")).toMatchObject({
      read: 3,
      imported: 1,
      rejected: 2,
    });
    expect(await count("companies")).toBe(0);
    expect(await count("files")).toBe(0);
    expect(await storedFileCount()).toBe(0);
  });

  it("imports rows, rejects bad ones and explains why", async () => {
    const report = await migrateSheet(db, options(false));
    expect(tab(report, "Data khách hàng")).toMatchObject({
      imported: 2,
      rejected: 1,
    });
    expect(tab(report, "Báo cáo đã xuất")).toMatchObject({
      imported: 1,
      rejected: 2,
    });
    expect(tab(report, "Đăng ký Tư vấn & Kiểm định")).toMatchObject({
      imported: 1,
      rejected: 1,
    });
    expect(tab(report, "Góp ý")).toMatchObject({ imported: 1 });
    expect(tab(report, "Số liệu thành tựu")).toMatchObject({ imported: 2 });
    expect(tab(report, "Bản dịch")).toMatchObject({ imported: 1, rejected: 1 });

    const reasons = report.rejects.map((item) => item.reason).join("\n");
    expect(reasons).toContain("Mã báo cáo không đúng dạng");
    expect(reasons).toContain("Không tìm thấy tệp PDF");
    expect(reasons).toContain("JSON");
    expect(reasons).toContain("Loại yêu cầu không hợp lệ");
    expect(report.warnings.join("\n")).toContain("Cột lạ");
    expect(tab(report, "Bài viết")).toMatchObject({
      read: 3,
      imported: 2,
      rejected: 1,
    });
    expect(reasons).toContain("Trạng thái");
    expect(report.warnings.join("\n")).toContain("giữ liên kết Google");

    expect(await count("companies")).toBe(2);
    expect(await count("reports")).toBe(2);
    expect(await count("report_exports")).toBe(1);
    expect(await count("files")).toBe(5);
    expect(await storedFileCount()).toBe(5);
  });

  it("maps posts: legacy code, flags, local images and kept external links", async () => {
    const rows = await database.pool.query(
      "select legacy_code, section, status, featured, popular, spotlight, like_base, read_minutes, cover_file_id, cover_url, body from posts order by legacy_code",
    );
    expect(rows.rows).toHaveLength(2);
    const [first, second] = rows.rows;
    expect(first).toMatchObject({
      legacy_code: "P-20261119-AAAA",
      section: "tin-tuc",
      status: "published",
      featured: true,
      popular: false,
      spotlight: true,
      like_base: 7,
      read_minutes: 5,
      cover_url: null,
    });
    expect(first.cover_file_id).not.toBeNull();
    expect(JSON.stringify(first.body)).toContain(`/api/v1/files/`);
    expect(JSON.stringify(first.body)).not.toContain("googleusercontent");
    expect(second).toMatchObject({
      legacy_code: "P-20261119-BBBB",
      section: "thanh-tuu",
      status: "draft",
      cover_file_id: null,
    });
    expect(second.cover_url).toContain("MISSING123456789");
    const attached = await database.pool.query(
      "select count(*) from post_files",
    );
    expect(Number(attached.rows[0].count)).toBe(2);
  });

  it("links owner, consents, snapshot parts and file references", async () => {
    const owner = await database.pool.query(
      "select id, email_verified_at from users where email = 'an@example.com'",
    );
    expect(owner.rowCount).toBe(1);
    expect(owner.rows[0].email_verified_at).not.toBeNull();

    const report = await database.pool.query(
      "select r.status, r.owner_user_id, c.user_id, c.logo_file_id, c.primary_sector, c.headcount_tier, c.industry, c.report_period, c.report_year from reports r join companies c on c.id = r.company_id where r.code = 'ESG-20261101-ABCD'",
    );
    const row = report.rows[0];
    expect(row.status).toBe("exported");
    expect(row.owner_user_id).toBe(owner.rows[0].id);
    expect(row.user_id).toBe(owner.rows[0].id);
    expect(row.logo_file_id).not.toBeNull();
    expect(row.primary_sector).toBe("MAN");
    expect(row.headcount_tier).toBe("50-199");
    expect(row).toMatchObject({
      industry: "manufacturing",
      report_period: "full_year",
      report_year: 2025,
    });

    const consents = await database.pool.query(
      "select kind, granted from consents c join companies o on o.id = c.company_id where o.legal_name in ('Công ty Một', 'Công ty Hai') order by kind",
    );
    expect(consents.rows.map((item) => item.kind)).toEqual([
      "matching",
      "research",
    ]);

    const exported = await database.pool.query(
      "select snapshot, pdf_file_id, docx_file_id, status, created_at from report_exports where export_code = 'RX-20261103-AAAAAA'",
    );
    expect(exported.rows[0].snapshot.company.name).toBe("Công ty Một");
    expect(exported.rows[0].pdf_file_id).not.toBeNull();
    expect(exported.rows[0].docx_file_id).not.toBeNull();
    expect(exported.rows[0].status).toBe("complete");
    expect(exported.rows[0].created_at.toISOString()).toBe(
      "2026-11-03T01:00:00.000Z",
    );

    const referenced = await database.pool.query(
      "select count(*) from files where referenced_at is null",
    );
    expect(Number(referenced.rows[0].count)).toBe(0);
  });

  it("maps inquiries, feedback, stats and translations", async () => {
    const inquiry = await database.pool.query(
      "select kind, status, priority, sector, headcount_tier, contact_consent from inquiries",
    );
    expect(inquiry.rows).toEqual([
      {
        kind: "consulting",
        status: "contacting",
        priority: "high",
        sector: "SER",
        headcount_tier: "10-49",
        contact_consent: "yes",
      },
    ]);
    const feedback = await database.pool.query(
      "select kind, comment, invite_sent_at, submitted_at from feedbacks",
    );
    expect(feedback.rows[0].kind).toBe("direct");
    expect(feedback.rows[0].invite_sent_at).not.toBeNull();
    const stats = await database.pool.query(
      "select value, label from achievement_stats order by position",
    );
    expect(stats.rows).toEqual([
      { value: "120+", label: SOURCE_TEXT },
      { value: "50+", label: "Báo cáo" },
    ]);
    const translation = await database.pool.query(
      "select auto_text, manual_text from translations where source_hash = $1 and locale = 'en'",
      [hashText(SOURCE_TEXT)],
    );
    expect(translation.rows[0]).toEqual({
      auto_text: "Participating businesses",
      manual_text: "Companies taking part",
    });
  });

  it("is idempotent: a second run imports nothing new", async () => {
    const report = await migrateSheet(db, options(false));
    expect(tab(report, "Data khách hàng")).toMatchObject({
      imported: 0,
      skipped: 2,
    });
    expect(tab(report, "Báo cáo đã xuất")).toMatchObject({
      imported: 0,
      skipped: 1,
    });
    expect(tab(report, "Đăng ký Tư vấn & Kiểm định").imported).toBe(0);
    expect(tab(report, "Góp ý").imported).toBe(0);
    expect(tab(report, "Bản dịch").imported).toBe(0);
    expect(tab(report, "Bài viết")).toMatchObject({
      imported: 0,
      skipped: 2,
      rejected: 1,
    });
    expect(await count("posts")).toBe(2);
    expect(await count("files")).toBe(5);
    expect(await count("companies")).toBe(2);
  });

  it("imports an export with a missing file when allowed", async () => {
    const report = await migrateSheet(db, options(false, true));
    expect(tab(report, "Báo cáo đã xuất").imported).toBe(1);
    expect(report.warnings.join("\n")).toContain("thiếu tệp PDF");
    const row = await database.pool.query(
      "select pdf_file_id from report_exports where export_code = 'RX-20261103-BBBBBB'",
    );
    expect(row.rows[0].pdf_file_id).toBeNull();
  });

  it("downloads post images from Google links when asked", async () => {
    await database.pool.query("delete from posts");
    const fetched: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        fetched.push(url);
        return new Response(PNG, { status: 200 });
      }),
    );
    try {
      const report = await migrateSheet(db, {
        ...options(false),
        downloadImages: true,
      });
      expect(tab(report, "Bài viết")).toMatchObject({
        imported: 2,
        rejected: 1,
      });
      expect(fetched.some((url) => url.includes("MISSING123456789"))).toBe(
        true,
      );
      const rows = await database.pool.query(
        "select cover_file_id, cover_url from posts where legacy_code = 'P-20261119-BBBB'",
      );
      expect(rows.rows[0].cover_file_id).not.toBeNull();
      expect(rows.rows[0].cover_url).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
