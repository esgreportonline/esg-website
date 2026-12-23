import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { PROFILE_FIELDS } from "@esg/shared/node";
import request from "supertest";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { signToken } from "../src/common/signed-token.js";
import { CompaniesService } from "../src/companies/companies.service.js";
import { createDatabase } from "../src/database/client.js";
import { runMigrations } from "../src/database/migrate.js";
import { FilesService } from "../src/files/files.service.js";
import { CleanupService } from "../src/jobs/cleanup.service.js";
import { importQuestionBank } from "../src/question-bank/import-question-bank.js";
import { QUESTION_BANK_XLSX } from "../src/question-bank/question-bank-fixture.js";
import { adminSession } from "./helpers/admin-session.js";
import {
  createTestApp,
  resetState,
  type TestApp,
} from "./helpers/create-test-app.js";
import {
  createTemporaryDatabase,
  type TemporaryDatabase,
} from "./helpers/test-database.js";

let database: TemporaryDatabase;
let testApp: TestApp;
let storageDir: string;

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
  company: { name: "Công ty ABC" },
  answers: {},
  activeGroupId: null,
  plan: { tasks: [], goal: "", resources: "", reviewCycle: "" },
  theme: null,
});

const DRAFT = {
  version: 2,
  savedAt: "2026-01-01T00:00:00.000Z",
  company: {},
  answers: {},
  activeGroupId: null,
};

const COMPANY_FIELDS: Record<string, string> = {
  name: "Công ty ABC",
  industry: "manufacturing",
  headcount: "50-199",
  address: "1 Lê Lợi, Hà Nội",
  reportPeriod: "full_year",
  reportYear: "2025",
  reportScope: "",
  taxCode: "0100000000",
  contactName: "",
  email: "abc@example.com",
  phone: "",
  advisoryNeed: "",
  assessmentNeed: "",
  consentB2B: "yes",
  consentData: "",
};

function api() {
  return request(testApp.app.getHttpServer());
}

function db() {
  return createDatabase(database.pool);
}

async function rows<T extends Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  return (await database.pool.query<T>(sql, params)).rows;
}

async function count(table: string): Promise<number> {
  return Number(
    (await rows<{ n: string }>(`select count(*) as n from ${table}`))[0]?.n ??
      0,
  );
}

async function login(email: string): Promise<string> {
  await api()
    .post("/api/v1/auth/email/request")
    .send({ email, locale: "vi" })
    .expect(200);
  const verified = await api()
    .post("/api/v1/auth/email/verify")
    .send({ email, code: testApp.mail.lastCode() })
    .expect(200);
  const cookies = verified.headers["set-cookie"] as unknown as string[];
  return cookies.map((cookie) => cookie.split(";")[0]).join("; ");
}

function saveCompany(cookie?: string, extra: Record<string, string> = {}) {
  const call = api().post("/api/v1/companies");
  if (cookie !== undefined) {
    call.set("Cookie", cookie);
  }
  for (const [key, value] of Object.entries({ ...COMPANY_FIELDS, ...extra })) {
    call.field(key, value);
  }
  return call;
}

async function newReport(
  cookie?: string,
): Promise<{ reportCode: string; claimToken: string | null }> {
  const response = await saveCompany(cookie).expect(200);
  return response.body as { reportCode: string; claimToken: string | null };
}

function claimTicket(reportCode: string, age = 0): string {
  return signToken(
    process.env["SESSION_SECRET"] ?? "",
    "claim",
    reportCode,
    Date.now() - age,
  );
}

interface ExportOptions {
  cookie?: string;
  pdf?: Buffer | null;
  docx?: Buffer | null;
  status?: string;
  claimToken?: string | null;
}

function postExport(reportCode: string, options: ExportOptions = {}) {
  const call = api()
    .post("/api/v1/reports/exports")
    .field("reportCode", reportCode)
    .field("locale", "vi")
    .field("status", options.status ?? "complete")
    .field("theme", "default")
    .field("snapshot", SNAPSHOT);
  const claimToken =
    options.claimToken === undefined
      ? claimTicket(reportCode)
      : options.claimToken;
  if (claimToken !== null) {
    call.field("claimToken", claimToken);
  }
  if (options.cookie !== undefined) {
    call.set("Cookie", options.cookie);
  }
  const pdf = options.pdf === undefined ? PDF : options.pdf;
  const docx = options.docx === undefined ? DOCX : options.docx;
  if (pdf !== null) {
    call.attach("pdf", pdf, {
      filename: "bao-cao.pdf",
      contentType: "application/pdf",
    });
  }
  if (docx !== null) {
    call.attach("docx", docx, { filename: "bao-cao.docx" });
  }
  return call;
}

async function exportOnce(reportCode: string, options: ExportOptions = {}) {
  const response = await postExport(reportCode, options).expect(200);
  return response.body as {
    exportId: string;
    reportCode: string;
    attachToken: string | null;
    claimToken: string | null;
  };
}

function cleanup(): CleanupService {
  return testApp.app.get(CleanupService);
}

beforeAll(async () => {
  storageDir = await mkdtemp(join(tmpdir(), "esg-storage-"));
  database = await createTemporaryDatabase();
  await runMigrations(database.pool);
  testApp = await createTestApp(database.url, { STORAGE_DIR: storageDir });
});

afterAll(async () => {
  await testApp.close();
  await database.drop();
  await rm(storageDir, { recursive: true, force: true });
});

beforeEach(async () => {
  await resetState(database.pool);
  await importQuestionBank(db(), { source: QUESTION_BANK_XLSX, publish: true });
});

describe("POST /companies", () => {
  it("tạo hồ sơ và báo cáo, trả mã báo cáo cùng mã nhận báo cáo", async () => {
    const { reportCode, claimToken } = await newReport();

    expect(reportCode).toMatch(/^ESG-\d{8}-[A-Z0-9]{4}$/);
    expect(claimToken).not.toBeNull();
    const [company] = await rows<{
      legal_name: string;
      primary_sector: string;
      headcount_tier: string;
    }>("select legal_name, primary_sector, headcount_tier from companies");
    expect(company).toEqual({
      legal_name: "Công ty ABC",
      primary_sector: "MAN",
      headcount_tier: "50-199",
    });
    expect(await count("reports")).toBe(1);
  });

  it("cập nhật cùng hồ sơ khi gửi lại đúng mã báo cáo, ghi lịch sử đồng ý khi đổi ý", async () => {
    const { reportCode, claimToken } = await newReport();
    const ticket = { reportCode, claimToken: claimToken ?? "" };
    await saveCompany(undefined, {
      ...ticket,
      name: "Công ty ABC mới",
      consentB2B: "",
    }).expect(200);
    await saveCompany(undefined, { ...ticket, consentB2B: "" }).expect(200);

    expect(await count("companies")).toBe(1);
    expect(await count("reports")).toBe(1);
    const [company] = await rows<{ legal_name: string }>(
      "select legal_name from companies",
    );
    expect(company?.legal_name).toBe("Công ty ABC");
    const consents = await rows<{ kind: string; granted: boolean }>(
      "select kind, granted from consents order by created_at, id",
    );
    expect(
      consents
        .filter((row) => row.kind === "matching")
        .map((row) => row.granted),
    ).toEqual([true, false]);
    expect(consents.filter((row) => row.kind === "research")).toEqual([]);
  });

  it("nhận đủ mọi trường của hồ sơ kèm mã báo cáo và mã nhận báo cáo, lưu cả trường mở rộng", async () => {
    const { reportCode, claimToken } = await newReport();
    const extras: Record<string, string> = {
      ...Object.fromEntries(PROFILE_FIELDS.map((key) => [key, ""])),
      secondarySectors: "retail,services",
      capabilities: "machinery,unknown",
      revenueBand: "10to50",
    };
    const call = api().post("/api/v1/companies");
    for (const [key, value] of Object.entries({
      ...COMPANY_FIELDS,
      ...extras,
    })) {
      call.field(key, value);
    }
    call.field("reportCode", reportCode).field("claimToken", claimToken ?? "");

    const response = await call.expect(200);

    expect(response.body.reportCode).toBe(reportCode);
    expect(await count("reports")).toBe(1);
    const [company] = await rows<{
      secondary_sectors: string[];
      capabilities: string[];
      revenue_band: string;
    }>("select secondary_sectors, capabilities, revenue_band from companies");
    expect(company).toMatchObject({
      secondary_sectors: ["retail", "services"],
      capabilities: ["machinery", "unknown"],
      revenue_band: "10to50",
    });
  });

  it("lưu logo hợp lệ và từ chối logo sai định dạng", async () => {
    const good = await api()
      .post("/api/v1/companies")
      .field(COMPANY_FIELDS)
      .attach("logo", PNG, { filename: "logo.png" })
      .expect(200);
    expect(good.body.reportCode).toBeDefined();
    const [file] = await rows<{
      kind: string;
      mime: string;
      referenced_at: string | null;
    }>("select kind, mime, referenced_at from files");
    expect(file).toMatchObject({ kind: "logo", mime: "image/png" });
    expect(file?.referenced_at).not.toBeNull();

    const bad = await api()
      .post("/api/v1/companies")
      .field(COMPANY_FIELDS)
      .attach("logo", Buffer.from("<html></html>"), {
        filename: "logo.png",
        contentType: "image/png",
      })
      .expect(400);
    expect(bad.body.error.code).toBe("invalid_file");
  });

  it("từ chối logo quá 2 MB bằng mã 413 (file_too_large sát ngưỡng, payload_too_large khi vượt xa)", async () => {
    const justOver = Buffer.concat([
      PNG,
      Buffer.alloc(2 * 1024 * 1024 + 1 - PNG.length),
    ]);
    const near = await api()
      .post("/api/v1/companies")
      .field(COMPANY_FIELDS)
      .attach("logo", justOver, { filename: "logo.png" })
      .expect(413);
    expect(near.body.error.code).toBe("file_too_large");

    const far = await api()
      .post("/api/v1/companies")
      .field(COMPANY_FIELDS)
      .attach("logo", Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]), {
        filename: "logo.png",
      })
      .expect(413);
    expect(far.body.error.code).toBe("payload_too_large");
    expect(await count("companies")).toBe(0);
  });

  it("từ chối dữ liệu thiếu hoặc sai", async () => {
    const response = await saveCompany(undefined, { name: "" }).expect(400);
    expect(response.body.error.code).toBe("invalid_company");
  });

  it("báo 503 khi chưa có bộ câu hỏi đã phát hành", async () => {
    await database.pool.query("truncate question_banks cascade");
    const response = await saveCompany().expect(503);
    expect(response.body.error.code).toBe("survey_bank_unavailable");
  });

  it("không cho người khác cập nhật hồ sơ của báo cáo đã có chủ", async () => {
    const owner = await login("chu@example.com");
    const { reportCode } = await newReport(owner);
    await saveCompany(undefined, { reportCode }).expect(403);
    const other = await login("khac@example.com");
    await saveCompany(other, { reportCode }).expect(403);
    await saveCompany(owner, { reportCode, name: "Tên mới" }).expect(200);
    await saveCompany(undefined, {
      reportCode,
      claimToken: claimTicket(reportCode),
    }).expect(403);
  });

  it("chỉ có mã báo cáo thì không sửa được hồ sơ chưa xác minh và không lấy được claimToken", async () => {
    const { reportCode, claimToken } = await newReport();
    const other = await newReport();
    const stranger = await login("khac@example.com");
    const attempts = [
      saveCompany(undefined, { reportCode, name: "Kẻ lạ" }),
      saveCompany(undefined, {
        reportCode,
        name: "Kẻ lạ",
        claimToken: other.claimToken ?? "",
      }),
      saveCompany(undefined, {
        reportCode,
        name: "Kẻ lạ",
        claimToken: claimTicket(reportCode, 8 * 24 * 3_600_000),
      }),
      saveCompany(stranger, { reportCode, name: "Kẻ lạ" }),
    ];
    for (const attempt of attempts) {
      const denied = await attempt.expect(403);
      expect(denied.body.error.code).toBe("invalid_claim_token");
      expect(denied.body.claimToken).toBeUndefined();
    }
    expect(
      await rows<{ legal_name: string }>(
        "select distinct legal_name from companies",
      ),
    ).toEqual([{ legal_name: "Công ty ABC" }]);
    expect(await count("companies")).toBe(2);

    const saved = await saveCompany(undefined, {
      reportCode,
      name: "Chủ sửa",
      claimToken: claimTicket(reportCode, 6 * 24 * 3_600_000),
    }).expect(200);
    expect(saved.body).toEqual({ reportCode, claimToken: expect.any(String) });
    expect(saved.body.claimToken).not.toBe(claimToken);
    expect(
      await rows("select 1 from companies where legal_name = 'Chủ sửa'"),
    ).toHaveLength(1);
  });

  it("không ghi đè hồ sơ khi báo cáo được người khác nhận ngay trong lúc đang lưu", async () => {
    const { reportCode, claimToken } = await newReport();
    const owner = await login("chu@example.com");
    const service = testApp.app.get(CompaniesService) as unknown as {
      findExisting: (code: string | null) => Promise<unknown>;
    };
    const original = service.findExisting.bind(service);
    const spy = vi
      .spyOn(service, "findExisting")
      .mockImplementationOnce(async (code) => {
        const found = await original(code);
        await api()
          .post("/api/v1/reports/claim")
          .set("Cookie", owner)
          .send({ reportCode, claimToken })
          .expect(200);
        return found;
      });

    const denied = await saveCompany(undefined, {
      reportCode,
      name: "Đến sau",
      claimToken: claimToken ?? "",
    });
    spy.mockRestore();

    expect(denied.status).toBe(403);
    const [company] = await rows<{ legal_name: string }>(
      "select legal_name from companies",
    );
    expect(company?.legal_name).toBe("Công ty ABC");
  });
});

describe("POST /reports/exports", () => {
  it("lưu bản xuất ẩn danh, trả mã bản xuất và attachToken", async () => {
    const { reportCode } = await newReport();
    const result = await exportOnce(reportCode);

    expect(result.exportId).toMatch(/^RX-\d{8}-[A-Z0-9]{6}$/);
    expect(result.attachToken).toEqual(expect.any(String));
    const [exported] = await rows<{ status: string; brand: string }>(
      "select status, brand from report_exports",
    );
    expect(exported).toEqual({ status: "complete", brand: "default" });
    const [report] = await rows<{
      status: string;
      owner_user_id: string | null;
    }>("select status, owner_user_id from reports");
    expect(report).toEqual({ status: "exported", owner_user_id: null });
    const referenced = await rows<{ referenced_at: string | null }>(
      "select referenced_at from files",
    );
    expect(referenced).toHaveLength(2);
    expect(referenced.every((row) => row.referenced_at !== null)).toBe(true);
  });

  it("gắn chủ ngay khi gọi lúc đã đăng nhập và không phát attachToken", async () => {
    const cookie = await login("chu@example.com");
    const { reportCode } = await newReport(cookie);
    const result = await exportOnce(reportCode, { cookie });

    expect(result.attachToken).toBeNull();
    const [report] = await rows<{ owner_user_id: string | null }>(
      "select owner_user_id from reports",
    );
    expect(report?.owner_user_id).not.toBeNull();
  });

  it("từ chối thiếu tệp, tệp sai chữ ký, mã báo cáo lạ và nội dung báo cáo hỏng", async () => {
    const { reportCode } = await newReport();

    const none = await postExport(reportCode, { pdf: null, docx: null }).expect(
      400,
    );
    expect(none.body.error.code).toBe("invalid_request");

    const fakePdf = await postExport(reportCode, {
      pdf: Buffer.from("không phải pdf"),
      docx: null,
    }).expect(400);
    expect(fakePdf.body.error.code).toBe("invalid_file");

    const unknown = await postExport("ESG-20200101-ZZZZ").expect(404);
    expect(unknown.body.error.code).toBe("report_not_found");

    const broken = await api()
      .post("/api/v1/reports/exports")
      .field("reportCode", reportCode)
      .field("locale", "vi")
      .field("status", "complete")
      .field("theme", "default")
      .field("snapshot", "{không phải json")
      .attach("pdf", PDF, { filename: "a.pdf" })
      .expect(400);
    expect(broken.body.error.code).toBe("invalid_snapshot");
    expect(await count("report_exports")).toBe(0);
  });

  it("giữ tất cả lần xuất của một báo cáo, không xóa bản cũ", async () => {
    const owner = await login("chu@example.com");
    const { reportCode } = await newReport(owner);
    const ids: string[] = [];
    for (let index = 0; index < 7; index += 1) {
      ids.push((await exportOnce(reportCode, { cookie: owner })).exportId);
    }

    const mine = await api()
      .get("/api/v1/my-reports")
      .set("Cookie", owner)
      .expect(200);
    const listed = (mine.body.reports as { exportId: string }[]).map(
      (report) => report.exportId,
    );
    expect(listed).toHaveLength(7);
    expect(new Set(listed)).toEqual(new Set(ids));
    expect(await count("report_exports")).toBe(7);
    const deleted = await rows<{ n: string }>(
      "select count(*) as n from files where deleted_at is not null",
    );
    expect(Number(deleted[0]?.n)).toBe(0);
    const live = await rows<{ n: string }>(
      "select count(*) as n from files where deleted_at is null",
    );
    expect(Number(live[0]?.n)).toBe(14);
  });

  it("báo cáo chưa xác minh chỉ nhận bản xuất khi kèm đúng claimToken, và trả mã mới", async () => {
    const { reportCode, claimToken } = await newReport();
    const other = await newReport();
    const stranger = await login("khac@example.com");
    const attempts: ExportOptions[] = [
      { claimToken: null },
      { claimToken: other.claimToken },
      { claimToken: claimTicket(reportCode, 8 * 24 * 3_600_000) },
      { claimToken: null, cookie: stranger },
    ];
    for (const options of attempts) {
      const denied = await postExport(reportCode, options).expect(403);
      expect(denied.body.error.code).toBe("invalid_claim_token");
    }
    expect(await count("report_exports")).toBe(0);
    expect(await count("files")).toBe(0);
    expect(
      await rows("select 1 from reports where owner_user_id is not null"),
    ).toEqual([]);

    const first = await exportOnce(reportCode, { claimToken });
    expect(first.claimToken).toEqual(expect.any(String));
    const second = await exportOnce(reportCode, {
      claimToken: first.claimToken,
    });
    expect(second.attachToken).toEqual(expect.any(String));

    const verified = await exportOnce(reportCode, {
      cookie: stranger,
      claimToken: second.claimToken,
    });
    expect(verified).toMatchObject({ attachToken: null, claimToken: null });
    await exportOnce(reportCode, { cookie: stranger, claimToken: null });
  });

  it.each([
    ["khách chưa đăng nhập", false],
    ["người khác đã đăng nhập", true],
  ])(
    "giữ nguyên chủ khi báo cáo được nhận trong lúc %s đang tải tệp lên",
    async (_, signedIn) => {
      const { reportCode, claimToken } = await newReport();
      const owner = await login("chu@example.com");
      const intruder = signedIn ? await login("khac@example.com") : undefined;
      const files = testApp.app.get(FilesService);
      const original = files.upload.bind(files);
      const spy = vi
        .spyOn(files, "upload")
        .mockImplementationOnce(async (input) => {
          await api()
            .post("/api/v1/reports/claim")
            .set("Cookie", owner)
            .send({ reportCode, claimToken })
            .expect(200);
          return original(input);
        });

      const response = await postExport(reportCode, {
        claimToken,
        ...(intruder === undefined ? {} : { cookie: intruder }),
      });
      spy.mockRestore();

      expect(response.status).toBe(403);
      const [report] = await rows<{ email: string | null }>(
        "select u.email from reports r left join users u on u.id = r.owner_user_id",
      );
      expect(report?.email).toBe("chu@example.com");
      expect(await count("report_exports")).toBe(0);
      expect(
        await rows("select 1 from files where deleted_at is null"),
      ).toEqual([]);
    },
  );

  it("không cho người chưa đăng nhập xuất thêm vào báo cáo đã có chủ", async () => {
    const cookie = await login("chu@example.com");
    const { reportCode } = await newReport(cookie);
    await postExport(reportCode).expect(403);
    const other = await login("khac@example.com");
    await postExport(reportCode, { cookie: other }).expect(403);
  });
});

describe("gắn bản xuất vào email", () => {
  it("gắn lần đầu, lặp lại trả already, người khác nhận 409 owner_conflict", async () => {
    const { reportCode } = await newReport();
    const { exportId, attachToken } = await exportOnce(reportCode);
    const owner = await login("chu@example.com");

    const first = await api()
      .post(`/api/v1/reports/exports/${exportId}/attach`)
      .set("Cookie", owner)
      .send({ attachToken })
      .expect(200);
    expect(first.body).toEqual({ status: "attached" });

    const again = await api()
      .post(`/api/v1/reports/exports/${exportId}/attach`)
      .set("Cookie", owner)
      .send({ attachToken })
      .expect(200);
    expect(again.body).toEqual({ status: "already" });

    const other = await login("khac@example.com");
    const conflict = await api()
      .post(`/api/v1/reports/exports/${exportId}/attach`)
      .set("Cookie", other)
      .send({ attachToken })
      .expect(409);
    expect(conflict.body.error.code).toBe("owner_conflict");
    const [company] = await rows<{ user_id: string | null }>(
      "select user_id from companies",
    );
    expect(company?.user_id).not.toBeNull();
  });

  it("vẫn gắn được sau 6 ngày, hết hạn sau 7 ngày kể từ lúc xuất", async () => {
    const { reportCode } = await newReport();
    const { exportId } = await exportOnce(reportCode);
    const owner = await login("chu@example.com");
    const day = 24 * 3_600_000;
    const tokenAged = (age: number) =>
      signToken(
        process.env["SESSION_SECRET"] ?? "",
        "attach",
        exportId,
        Date.now() - age,
      );
    const send = (attachToken: string) =>
      api()
        .post(`/api/v1/reports/exports/${exportId}/attach`)
        .set("Cookie", owner)
        .send({ attachToken });

    const expired = await send(tokenAged(7 * day + 60_000)).expect(403);
    expect(expired.body.error.code).toBe("invalid_attach_token");
    await send(tokenAged(6 * day)).expect(200, { status: "attached" });
  });

  it("từ chối khi thiếu đăng nhập, sai token hoặc token của bản xuất khác", async () => {
    const { reportCode } = await newReport();
    const first = await exportOnce(reportCode);
    const second = await exportOnce(reportCode);
    const owner = await login("chu@example.com");
    const url = (id: string) => `/api/v1/reports/exports/${id}/attach`;

    await api()
      .post(url(first.exportId))
      .send({ attachToken: first.attachToken })
      .expect(401);
    const wrong = await api()
      .post(url(first.exportId))
      .set("Cookie", owner)
      .send({ attachToken: second.attachToken })
      .expect(403);
    expect(wrong.body.error.code).toBe("invalid_attach_token");
    await api()
      .post(url(first.exportId))
      .set("Cookie", owner)
      .send({ attachToken: "0.deadbeef" })
      .expect(403);
  });

  it("nhận báo cáo bằng claimToken, người khác nhận 409", async () => {
    const { reportCode, claimToken } = await newReport();
    const owner = await login("chu@example.com");

    await api()
      .post("/api/v1/reports/claim")
      .set("Cookie", owner)
      .send({ reportCode, claimToken })
      .expect(200, { status: "attached" });
    const other = await login("khac@example.com");
    const conflict = await api()
      .post("/api/v1/reports/claim")
      .set("Cookie", other)
      .send({ reportCode, claimToken })
      .expect(409);
    expect(conflict.body.error.code).toBe("owner_conflict");
    await api()
      .post("/api/v1/reports/claim")
      .set("Cookie", other)
      .send({ reportCode, claimToken: "1.abcdefghij" })
      .expect(403);
  });
});

describe("/my-reports", () => {
  async function ownedExport() {
    const owner = await login("chu@example.com");
    const { reportCode } = await newReport(owner);
    const { exportId } = await exportOnce(reportCode, {
      cookie: owner,
      status: "draft",
    });
    return { owner, reportCode, exportId };
  }

  it("liệt kê bản xuất của chủ đúng định dạng của @esg/shared", async () => {
    const { owner, reportCode, exportId } = await ownedExport();
    const { myReportListSchema } = await import("@esg/shared/node");

    const response = await api()
      .get("/api/v1/my-reports")
      .set("Cookie", owner)
      .expect(200);
    const parsed = myReportListSchema.parse(response.body);
    expect(parsed.reports).toHaveLength(1);
    expect(parsed.reports[0]).toMatchObject({
      exportId,
      reportCode,
      status: "draft",
      company: "Công ty ABC",
      locale: "vi",
      theme: "default",
      pdf: true,
      docx: true,
    });

    const stranger = await login("khac@example.com");
    const empty = await api()
      .get("/api/v1/my-reports")
      .set("Cookie", stranger)
      .expect(200);
    expect(empty.body).toEqual({ reports: [] });
    await api().get("/api/v1/my-reports").expect(401);
  });

  it("chỉ chủ báo cáo mới tải được tệp và nội dung", async () => {
    const { owner, exportId, reportCode } = await ownedExport();
    const stranger = await login("khac@example.com");
    const base = `/api/v1/my-reports/${exportId}`;

    const pdf = await api()
      .get(`${base}/files/pdf`)
      .set("Cookie", owner)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(pdf.headers["content-type"]).toContain("application/pdf");
    expect(pdf.headers["content-disposition"]).toContain("attachment");
    expect(pdf.headers["cache-control"]).toBe("private, no-store");
    expect(Buffer.compare(pdf.body as Buffer, PDF)).toBe(0);

    const snapshot = await api()
      .get(`${base}/snapshot`)
      .set("Cookie", owner)
      .expect(200);
    expect(snapshot.body.reportCode).toBe(reportCode);
    expect(snapshot.body.snapshot.version).toBe(1);

    for (const path of [
      `${base}/files/pdf`,
      `${base}/files/docx`,
      `${base}/snapshot`,
    ]) {
      const denied = await api().get(path).set("Cookie", stranger).expect(404);
      expect(denied.body.error.code).toBe("report_not_found");
      await api().get(path).expect(401);
    }
    await api().delete(base).set("Cookie", stranger).expect(404);
    await api().get(`${base}/files/exe`).set("Cookie", owner).expect(400);
    await api()
      .get("/api/v1/my-reports/khong-hop-le/snapshot")
      .set("Cookie", owner)
      .expect(400);
  });

  it("xóa một bản xuất thì đánh dấu xóa tệp, xóa bản cuối thì xóa báo cáo nhưng giữ hồ sơ đã xác minh", async () => {
    const owner = await login("chu@example.com");
    const { reportCode } = await newReport(owner);
    const first = await exportOnce(reportCode, { cookie: owner });
    const second = await exportOnce(reportCode, { cookie: owner });

    await api()
      .delete(`/api/v1/my-reports/${first.exportId}`)
      .set("Cookie", owner)
      .expect(204);
    expect(await count("report_exports")).toBe(1);
    expect(await count("reports")).toBe(1);
    const gone = await rows<{ n: string }>(
      "select count(*) as n from files where deleted_at is not null",
    );
    expect(Number(gone[0]?.n)).toBe(2);

    await api()
      .delete(`/api/v1/my-reports/${second.exportId}`)
      .set("Cookie", owner)
      .expect(204);
    expect(await count("reports")).toBe(0);
    expect(await count("companies")).toBe(1);
    const all = await rows<{ n: string }>(
      "select count(*) as n from files where deleted_at is not null",
    );
    expect(Number(all[0]?.n)).toBe(4);
  });
});

describe("/drafts", () => {
  const url = "/api/v1/drafts";

  it("yêu cầu đăng nhập", async () => {
    await api().get(url).expect(401);
    await api().put(url).send({}).expect(401);
  });

  it("lưu, đọc, ghi đè theo mốc thời gian và xóa bản nháp chưa gắn báo cáo", async () => {
    const cookie = await login("chu@example.com");
    const empty = await api().get(url).set("Cookie", cookie).expect(200);
    expect(empty.body).toEqual({ draft: null });

    const saved = await api()
      .put(url)
      .set("Cookie", cookie)
      .send({ reportCode: null, schemaVersion: 2, data: DRAFT })
      .expect(200);
    const read = await api().get(url).set("Cookie", cookie).expect(200);
    expect(read.body.draft).toMatchObject({
      data: DRAFT,
      schemaVersion: 2,
      updatedAt: saved.body.updatedAt,
    });

    const next = { ...DRAFT, savedAt: "2026-02-02T00:00:00.000Z" };
    const updated = await api()
      .put(url)
      .set("Cookie", cookie)
      .send({
        reportCode: null,
        schemaVersion: 2,
        data: next,
        baseUpdatedAt: saved.body.updatedAt,
      })
      .expect(200);
    expect(updated.body.updatedAt).not.toBe(saved.body.updatedAt);

    await api().delete(url).set("Cookie", cookie).expect(204);
    expect((await api().get(url).set("Cookie", cookie)).body).toEqual({
      draft: null,
    });
  });

  it("báo 409 draft_conflict khi mốc thời gian không khớp và cho ghi đè khi người dùng chọn", async () => {
    const cookie = await login("chu@example.com");
    const saved = await api()
      .put(url)
      .set("Cookie", cookie)
      .send({ reportCode: null, schemaVersion: 2, data: DRAFT })
      .expect(200);

    const noBase = await api()
      .put(url)
      .set("Cookie", cookie)
      .send({ reportCode: null, schemaVersion: 2, data: DRAFT })
      .expect(409);
    expect(noBase.body.error).toMatchObject({
      code: "draft_conflict",
      updatedAt: saved.body.updatedAt,
    });

    await api()
      .put(url)
      .set("Cookie", cookie)
      .send({
        reportCode: null,
        schemaVersion: 2,
        data: DRAFT,
        baseUpdatedAt: "2020-01-01T00:00:00.000Z",
      })
      .expect(409);

    await api()
      .put(url)
      .set("Cookie", cookie)
      .send({
        reportCode: null,
        schemaVersion: 2,
        data: DRAFT,
        overwrite: true,
      })
      .expect(200);
  });

  it("tách bản nháp theo báo cáo, chỉ chủ báo cáo mới dùng được và từ chối dữ liệu sai", async () => {
    const owner = await login("chu@example.com");
    const { reportCode } = await newReport(owner);
    await api()
      .put(url)
      .set("Cookie", owner)
      .send({ reportCode, schemaVersion: 2, data: DRAFT })
      .expect(200);
    const generic = await api().get(url).set("Cookie", owner).expect(200);
    expect(generic.body.draft).toBeNull();
    const scoped = await api()
      .get(`${url}?reportCode=${reportCode}`)
      .set("Cookie", owner)
      .expect(200);
    expect(scoped.body.draft.data).toEqual(DRAFT);

    const stranger = await login("khac@example.com");
    await api()
      .get(`${url}?reportCode=${reportCode}`)
      .set("Cookie", stranger)
      .expect(404);
    await api()
      .put(url)
      .set("Cookie", stranger)
      .send({ reportCode, schemaVersion: 2, data: DRAFT })
      .expect(404);

    const bad = await api()
      .put(url)
      .set("Cookie", owner)
      .send({ reportCode: null, schemaVersion: 2, data: { version: 2 } })
      .expect(400);
    expect(bad.body.error.code).toBe("invalid_draft");
    await api()
      .put(url)
      .set("Cookie", owner)
      .send({ reportCode: null, schemaVersion: 1, data: DRAFT })
      .expect(400);
  });
});

describe("/evidence", () => {
  async function firstQuestionCode(): Promise<string> {
    const [row] = await rows<{ code: string }>(
      "select code from questions order by code limit 1",
    );
    return row?.code ?? "";
  }

  function upload(
    cookie: string,
    reportCode: string,
    questionCode: string,
    file = PDF,
    name = "mc.pdf",
  ) {
    return api()
      .post("/api/v1/evidence")
      .set("Cookie", cookie)
      .field("reportCode", reportCode)
      .field("questionCode", questionCode)
      .attach("file", file, { filename: name });
  }

  it("tải lên, liệt kê, tải về và xóa minh chứng của chủ báo cáo", async () => {
    const owner = await login("chu@example.com");
    const { reportCode } = await newReport(owner);
    const code = await firstQuestionCode();

    const created = await upload(owner, reportCode, code).expect(200);
    expect(created.body).toMatchObject({
      questionCode: code,
      mime: "application/pdf",
      name: "mc.pdf",
    });

    const list = await api()
      .get(`/api/v1/evidence?reportCode=${reportCode}`)
      .set("Cookie", owner)
      .expect(200);
    expect(list.body.evidence).toHaveLength(1);

    const file = await api()
      .get(`/api/v1/evidence/${created.body.id}/file`)
      .set("Cookie", owner)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(Buffer.compare(file.body as Buffer, PDF)).toBe(0);

    await api()
      .delete(`/api/v1/evidence/${created.body.id}`)
      .set("Cookie", owner)
      .expect(204);
    expect(await count("evidence_files")).toBe(0);
    const [deleted] = await rows<{ deleted_at: string | null }>(
      "select deleted_at from files",
    );
    expect(deleted?.deleted_at).not.toBeNull();
  });

  it("chỉ cho phép khi đã đăng nhập và là chủ báo cáo", async () => {
    const { reportCode } = await newReport();
    const code = await firstQuestionCode();
    const anonymous = await api()
      .post("/api/v1/evidence")
      .field("reportCode", reportCode)
      .field("questionCode", code)
      .attach("file", PDF, { filename: "mc.pdf" })
      .expect(401);
    expect(anonymous.body.error.code).toBe("unauthorized");

    const user = await login("khac@example.com");
    const unowned = await upload(user, reportCode, code).expect(404);
    expect(unowned.body.error.code).toBe("report_not_found");

    const owner = await login("chu@example.com");
    const mine = await newReport(owner);
    const created = await upload(owner, mine.reportCode, code).expect(200);
    await api()
      .get(`/api/v1/evidence/${created.body.id}/file`)
      .set("Cookie", user)
      .expect(404);
    await api()
      .delete(`/api/v1/evidence/${created.body.id}`)
      .set("Cookie", user)
      .expect(404);
  });

  it("từ chối loại tệp sai, câu hỏi không tồn tại và quá 10 tệp mỗi câu", async () => {
    const owner = await login("chu@example.com");
    const { reportCode } = await newReport(owner);
    const code = await firstQuestionCode();

    const wrongType = await upload(
      owner,
      reportCode,
      code,
      DOCX,
      "mc.docx",
    ).expect(400);
    expect(wrongType.body.error.code).toBe("invalid_file");
    const wrongQuestion = await upload(owner, reportCode, "ZZZ-999").expect(
      400,
    );
    expect(wrongQuestion.body.error.code).toBe("invalid_question");

    for (let index = 0; index < 10; index += 1) {
      await upload(owner, reportCode, code, PDF, `mc-${index}.pdf`).expect(200);
    }
    const over = await upload(owner, reportCode, code).expect(409);
    expect(over.body.error.code).toBe("evidence_limit");
    const live = await rows<{ n: string }>(
      "select count(*) as n from files where deleted_at is null",
    );
    expect(Number(live[0]?.n)).toBe(10);
  });
});

describe("job dọn dẹp", () => {
  async function age(sql: string, params: unknown[] = []): Promise<void> {
    await database.pool.query(sql, params);
  }

  it("xóa bản xuất chưa gắn email sau 7 ngày, giữ bản đã có chủ và bản chưa đến hạn", async () => {
    const stale = await newReport();
    await exportOnce(stale.reportCode);
    const fresh = await newReport();
    await exportOnce(fresh.reportCode);
    const owner = await login("chu@example.com");
    const mine = await newReport(owner);
    await exportOnce(mine.reportCode, { cookie: owner });

    await age(
      "update report_exports set created_at = now() - interval '169 hours' where report_id in (select id from reports where code = $1 or owner_user_id is not null)",
      [stale.reportCode],
    );
    await age(
      "update report_exports set created_at = now() - interval '167 hours' where report_id in (select id from reports where code = $1)",
      [fresh.reportCode],
    );

    expect(await cleanup().unattachedExports()).toBe(1);
    const left = await rows<{ code: string }>(
      "select code from reports order by code",
    );
    expect(left.map((row) => row.code).sort()).toEqual(
      [fresh.reportCode, mine.reportCode].sort(),
    );
    expect(await count("report_exports")).toBe(2);
  });

  it("xóa báo cáo ẩn danh bỏ dở quá 7 ngày nhưng giữ báo cáo có chủ", async () => {
    const abandoned = await newReport();
    const owner = await login("chu@example.com");
    const mine = await newReport(owner);
    await age("update reports set created_at = now() - interval '8 days'");

    expect(await cleanup().abandonedReports()).toBe(1);
    const left = await rows<{ code: string }>("select code from reports");
    expect(left.map((row) => row.code)).toEqual([mine.reportCode]);
    expect(abandoned.reportCode).not.toBe(mine.reportCode);
    expect(await count("companies")).toBe(1);
  });

  it("đánh dấu xóa tệp mồ côi quá 24 giờ rồi xóa hẳn khỏi đĩa sau 7 ngày", async () => {
    const owner = await login("chu@example.com");
    const { reportCode } = await newReport(owner);
    await upload(owner, reportCode);
    await upload(owner, reportCode);
    const referenced = await rows<{ id: string }>("select id from files");
    expect(referenced).toHaveLength(2);

    const orphan = await rows<{ id: string; storage_key: string }>(
      "insert into files (storage_key, kind, mime, size, sha256) values ('2026/01/00000000-0000-4000-8000-000000000000', 'evidence', 'application/pdf', 1, $1) returning id, storage_key",
      ["a".repeat(64)],
    );
    expect(orphan).toHaveLength(1);

    async function upload(cookie: string, code: string) {
      const [question] = await rows<{ code: string }>(
        "select code from questions limit 1",
      );
      await api()
        .post("/api/v1/evidence")
        .set("Cookie", cookie)
        .field("reportCode", code)
        .field("questionCode", question?.code ?? "")
        .attach("file", PDF, { filename: `${Math.random()}.pdf` })
        .expect(200);
    }

    expect(await cleanup().orphanFiles()).toBe(0);
    await age(
      "update files set created_at = now() - interval '25 hours' where referenced_at is null",
    );
    expect(await cleanup().orphanFiles()).toBe(1);
    const stillThere = await rows<{ storage_key: string }>(
      "select storage_key from files where deleted_at is null",
    );
    expect(stillThere).toHaveLength(2);

    expect(await cleanup().purgedFiles()).toBe(0);
    const [key] = stillThere;
    await age("delete from evidence_files");
    await age("update files set deleted_at = now() - interval '8 days'");
    const disk = existsSync(join(storageDir, key?.storage_key ?? "x"));
    expect(disk).toBe(true);
    expect(await cleanup().purgedFiles()).toBe(3);
    expect(existsSync(join(storageDir, key?.storage_key ?? "x"))).toBe(false);
    expect(await count("files")).toBe(0);
  });

  it("xóa bản nháp quá 12 tháng", async () => {
    const cookie = await login("chu@example.com");
    await api()
      .put("/api/v1/drafts")
      .set("Cookie", cookie)
      .send({ reportCode: null, schemaVersion: 2, data: DRAFT })
      .expect(200);

    expect(await cleanup().staleDrafts()).toBe(0);
    await age(
      "update report_drafts set updated_at = now() - interval '13 months'",
    );
    expect(await cleanup().staleDrafts()).toBe(1);
    expect(await count("report_drafts")).toBe(0);
  });
});

describe("quản trị xóa hồ sơ doanh nghiệp", () => {
  async function companyId(reportCode: string): Promise<string> {
    const [row] = await rows<{ company_id: string }>(
      "select company_id from reports where code = $1",
      [reportCode],
    );
    return row?.company_id ?? "";
  }

  function remove(id: string, cookie?: string) {
    const call = api().delete(`/api/v1/admin/customers/${id}`);
    if (cookie !== undefined) {
      call.set("Cookie", cookie);
    }
    return call;
  }

  it("xóa hồ sơ, báo cáo, tệp, minh chứng, bản nháp báo cáo và giữ yêu cầu tư vấn, đánh giá", async () => {
    const admin = await adminSession(testApp.app, database.pool, "admin");
    const owner = await login("chu@example.com");
    const created = await api()
      .post("/api/v1/companies")
      .set("Cookie", owner)
      .field(COMPANY_FIELDS)
      .attach("logo", PNG, { filename: "logo.png" })
      .expect(200);
    const reportCode = created.body.reportCode as string;
    const id = await companyId(reportCode);
    await exportOnce(reportCode, { cookie: owner });
    await exportOnce(reportCode, { cookie: owner });
    const [question] = await rows<{ code: string }>(
      "select code from questions order by code limit 1",
    );
    await api()
      .post("/api/v1/evidence")
      .set("Cookie", owner)
      .field("reportCode", reportCode)
      .field("questionCode", question?.code ?? "")
      .attach("file", PDF, { filename: "mc.pdf" })
      .expect(200);
    for (const code of [reportCode, null]) {
      await api()
        .put("/api/v1/drafts")
        .set("Cookie", owner)
        .send({ reportCode: code, schemaVersion: 2, data: DRAFT })
        .expect(200);
    }
    await api()
      .post("/api/v1/inquiries")
      .send({
        kind: "consulting",
        companyName: "Công ty ABC",
        contactPhone: "0900 000 000",
        reportCode,
      })
      .expect(201);
    await database.pool.query(
      "insert into feedbacks (kind, email, report_id, export_id) select 'invite', 'chu@example.com', r.id, (select e.id from report_exports e where e.report_id = r.id limit 1) from reports r",
    );
    const other = await newReport();
    await exportOnce(other.reportCode);

    await remove(id, admin).expect(204);

    expect(
      (await rows<{ id: string }>("select id from companies")).map(
        (row) => row.id,
      ),
    ).toEqual([await companyId(other.reportCode)]);
    expect(await count("reports")).toBe(1);
    expect(await count("report_exports")).toBe(1);
    expect(await count("evidence_files")).toBe(0);
    expect(await rows("select report_id from report_drafts")).toEqual([
      { report_id: null },
    ]);
    expect(await rows("select company_id from inquiries")).toEqual([
      { company_id: null },
    ]);
    expect(await rows("select report_id, export_id from feedbacks")).toEqual([
      { report_id: null, export_id: null },
    ]);
    const kinds = await rows<{ kind: string; removed: boolean }>(
      "select kind, deleted_at is not null as removed from files order by kind, removed",
    );
    expect(
      kinds.filter((file) => file.removed).map((file) => file.kind),
    ).toEqual([
      "evidence",
      "export_docx",
      "export_docx",
      "export_pdf",
      "export_pdf",
      "logo",
    ]);
    expect(kinds.filter((file) => !file.removed)).toHaveLength(2);

    const audit = await rows<{
      entity: string;
      entity_id: string;
      meta: unknown;
    }>(
      "select entity, entity_id, meta from audit_logs where action = 'customer.delete'",
    );
    expect(audit).toEqual([
      {
        entity: "company",
        entity_id: id,
        meta: { reportCodes: [reportCode], exports: 2, evidence: 1 },
      },
    ]);

    await api()
      .get(`/api/v1/admin/customers/${id}`)
      .set("Cookie", admin)
      .expect(404);
    const again = await remove(id, admin).expect(404);
    expect(again.body.error.code).toBe("not_found");
    const mine = await api()
      .get("/api/v1/my-reports")
      .set("Cookie", owner)
      .expect(200);
    expect(mine.body).toEqual({ reports: [] });
  });

  it("xóa được hồ sơ đang chăm sóc và hồ sơ không còn báo cáo", async () => {
    const admin = await adminSession(testApp.app, database.pool, "admin");
    const { reportCode } = await newReport();
    const id = await companyId(reportCode);
    await api()
      .patch(`/api/v1/admin/customers/${id}`)
      .set("Cookie", admin)
      .send({ careNote: "Đang gọi" })
      .expect(200);
    await database.pool.query("delete from reports");

    await remove(id, admin).expect(204);
    expect(await count("companies")).toBe(0);
    expect(await count("consents")).toBe(0);
  });

  it("chỉ quản trị viên được xóa", async () => {
    const { reportCode } = await newReport();
    const id = await companyId(reportCode);
    await remove(id).expect(401);
    await remove(id, await login("chu@example.com")).expect(401);
    for (const role of ["ops", "content"] as const) {
      const denied = await remove(
        id,
        await adminSession(testApp.app, database.pool, role),
      ).expect(403);
      expect(denied.body.error.code).toBe("forbidden");
    }
    await remove(
      "khong-phai-uuid",
      await adminSession(testApp.app, database.pool, "admin"),
    ).expect(400);
    expect(await count("companies")).toBe(1);
  });
});

describe("quản trị tải báo cáo của doanh nghiệp", () => {
  async function companyId(reportCode: string): Promise<string> {
    const [row] = await rows<{ company_id: string }>(
      "select company_id from reports where code = $1",
      [reportCode],
    );
    return row?.company_id ?? "";
  }

  function session(role: "admin" | "content" | "ops"): Promise<string> {
    return adminSession(testApp.app, database.pool, role);
  }

  function fetchFile(
    company: string,
    exportId: string,
    format: string,
    cookie?: string,
  ) {
    const call = api().get(
      `/api/v1/admin/customers/${company}/exports/${exportId}/files/${format}`,
    );
    if (cookie !== undefined) {
      call.set("Cookie", cookie);
    }
    return call.buffer(true).parse((response, done) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => done(null, Buffer.concat(chunks)));
    });
  }

  function errorCode(body: unknown): string {
    return (
      JSON.parse((body as Buffer).toString("utf8")) as {
        error: { code: string };
      }
    ).error.code;
  }

  async function downloads(): Promise<
    { entity: string; entity_id: string; meta: Record<string, unknown> }[]
  > {
    return rows(
      "select entity, entity_id, meta from audit_logs where action = 'customer.report_download' order by created_at, id",
    );
  }

  it("liệt kê các lần xuất trong hồ sơ doanh nghiệp, kèm hạn xóa khi chưa gắn email", async () => {
    const ops = await session("ops");
    const anonymous = await newReport();
    const first = await exportOnce(anonymous.reportCode, {
      docx: null,
      status: "draft",
    });
    const owner = await login("chu@example.com");
    const owned = await newReport(owner);
    const second = await exportOnce(owned.reportCode, { cookie: owner });

    const unowned = await api()
      .get(`/api/v1/admin/customers/${await companyId(anonymous.reportCode)}`)
      .set("Cookie", ops)
      .expect(200);
    const [item] = unowned.body.exports as {
      createdAt: string;
      expiresAt: string;
    }[];
    expect(unowned.body.exports).toEqual([
      {
        exportId: first.exportId,
        reportCode: anonymous.reportCode,
        createdAt: expect.any(String),
        locale: "vi",
        status: "draft",
        pdf: true,
        docx: false,
        expiresAt: expect.any(String),
      },
    ]);
    expect(
      Date.parse(item?.expiresAt ?? "") - Date.parse(item?.createdAt ?? ""),
    ).toBe(7 * 24 * 3_600_000);

    const mine = await api()
      .get(`/api/v1/admin/customers/${await companyId(owned.reportCode)}`)
      .set("Cookie", ops)
      .expect(200);
    expect(mine.body.exports).toEqual([
      expect.objectContaining({
        exportId: second.exportId,
        pdf: true,
        docx: true,
        expiresAt: null,
      }),
    ]);
    expect(await downloads()).toEqual([]);
  });

  it("báo ngày hồ sơ tự xóa khi mọi báo cáo chưa gắn email, tính theo hạn muộn nhất", async () => {
    const ops = await session("ops");
    const day = 24 * 3_600_000;
    const exported = await newReport();
    await exportOnce(exported.reportCode);
    await exportOnce(exported.reportCode);
    const empty = await newReport();
    const owner = await login("chu@example.com");
    const owned = await newReport(owner);
    await database.pool.query(
      "update report_exports set created_at = now() - interval '5 days' where id = (select id from report_exports order by created_at limit 1)",
    );

    async function detail(reportCode: string) {
      const response = await api()
        .get(`/api/v1/admin/customers/${await companyId(reportCode)}`)
        .set("Cookie", ops)
        .expect(200);
      return response.body as {
        autoRemoveAt: string | null;
        exports: { expiresAt: string | null }[];
        reports: { createdAt: string }[];
      };
    }

    const withExports = await detail(exported.reportCode);
    const latest = Math.max(
      ...withExports.exports.map((item) => Date.parse(item.expiresAt ?? "")),
    );
    expect(Date.parse(withExports.autoRemoveAt ?? "")).toBe(latest);

    const withoutExport = await detail(empty.reportCode);
    expect(
      Date.parse(withoutExport.autoRemoveAt ?? "") -
        Date.parse(withoutExport.reports[0]?.createdAt ?? ""),
    ).toBe(7 * day);

    expect((await detail(owned.reportCode)).autoRemoveAt).toBeNull();

    await database.pool.query(
      "update reports set company_id = $1 where code = $2",
      [await companyId(empty.reportCode), owned.reportCode],
    );
    expect((await detail(empty.reportCode)).autoRemoveAt).toBeNull();
  });

  it("lọc hồ sơ sắp tự xóa, xếp hạn gần nhất lên đầu và khớp với việc dọn", async () => {
    const ops = await session("ops");
    const soon = await newReport();
    const later = await newReport();
    const owner = await login("chu@example.com");
    await newReport(owner);
    await database.pool.query(
      "update reports set created_at = now() - interval '6 days' where code = $1",
      [soon.reportCode],
    );

    async function list(query: string) {
      const response = await api()
        .get(`/api/v1/admin/customers${query}`)
        .set("Cookie", ops)
        .expect(200);
      return response.body as {
        total: number;
        items: { id: string; autoRemoveAt: string | null }[];
      };
    }

    expect((await list("")).total).toBe(3);
    const pending = await list("?autoRemove=pending");
    expect(pending.total).toBe(2);
    expect(pending.items.map((item) => item.id)).toEqual([
      await companyId(soon.reportCode),
      await companyId(later.reportCode),
    ]);
    expect(pending.items.every((item) => item.autoRemoveAt !== null)).toBe(
      true,
    );
    await api()
      .get("/api/v1/admin/customers?autoRemove=all")
      .set("Cookie", ops)
      .expect(400);

    const csv = await api()
      .get("/api/v1/admin/customers/export?autoRemove=pending")
      .set("Cookie", ops)
      .expect(200);
    const lines = csv.text.trim().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]?.endsWith("Ngày tạo,Tự xóa sau,Đang giữ lại")).toBe(true);

    await database.pool.query(
      "update reports set created_at = now() - interval '8 days' where code = $1",
      [soon.reportCode],
    );
    await cleanup().abandonedReports();
    const left = await list("?autoRemove=pending");
    expect(left.total).toBe(1);
    expect((await list("")).total).toBe(2);
  });

  it("việc dọn giữ hồ sơ có dữ liệu chăm sóc, chỉ xóa báo cáo quá hạn", async () => {
    const ops = await session("ops");
    const admin = await session("admin");
    const [assignee] = await rows<{ id: string }>(
      "select id from admin_users limit 1",
    );
    const changes: Record<string, unknown>[] = [
      { careStatus: "contacting" },
      { careNote: "Đã gọi điện" },
      { assignedAdminId: assignee?.id },
      { nextContactAt: "2030-01-01T09:00:00+07:00" },
    ];
    const kept: string[] = [];
    for (const change of changes) {
      const { reportCode } = await newReport();
      await exportOnce(reportCode);
      const id = await companyId(reportCode);
      await api()
        .patch(`/api/v1/admin/customers/${id}`)
        .set("Cookie", admin)
        .send(change)
        .expect(200);
      kept.push(id);
    }
    const unexported = await newReport();
    const keptUnexported = await companyId(unexported.reportCode);
    await api()
      .patch(`/api/v1/admin/customers/${keptUnexported}`)
      .set("Cookie", ops)
      .send({ careNote: "Hẹn gọi lại" })
      .expect(200);
    kept.push(keptUnexported);
    const untouched = await newReport();
    await exportOnce(untouched.reportCode);

    const before = await api()
      .get(`/api/v1/admin/customers/${kept[0]}`)
      .set("Cookie", ops)
      .expect(200);
    expect(before.body).toEqual(
      expect.objectContaining({ keptForCare: true, autoRemoveAt: null }),
    );
    const pending = await api()
      .get("/api/v1/admin/customers?autoRemove=pending")
      .set("Cookie", ops)
      .expect(200);
    expect(
      (pending.body.items as { id: string }[]).map((item) => item.id),
    ).toEqual([await companyId(untouched.reportCode)]);

    await database.pool.query(
      "update report_exports set created_at = now() - interval '8 days'",
    );
    await database.pool.query(
      "update reports set created_at = now() - interval '8 days'",
    );
    await cleanup().unattachedExports();
    await cleanup().abandonedReports();

    expect(await count("reports")).toBe(0);
    expect(await count("report_exports")).toBe(0);
    const left = await rows<{ id: string }>("select id from companies");
    expect(left.map((row) => row.id).sort()).toEqual([...kept].sort());
    expect(await count("consents")).toBeGreaterThan(0);

    const after = await api()
      .get(`/api/v1/admin/customers/${kept[0]}`)
      .set("Cookie", ops)
      .expect(200);
    expect(after.body).toEqual(
      expect.objectContaining({
        keptForCare: true,
        autoRemoveAt: null,
        reportCount: 0,
        reports: [],
      }),
    );
    expect(await cleanup().emptyCompanies()).toBe(0);
  });

  it("hồ sơ đã xác minh được giữ sau khi người dùng xóa hết báo cáo, không bao giờ tự xóa", async () => {
    const ops = await session("ops");
    const owner = await login("chu@example.com");
    const mine = await newReport(owner);
    const id = await companyId(mine.reportCode);
    const { exportId } = await exportOnce(mine.reportCode, { cookie: owner });
    const before = await api()
      .get(`/api/v1/admin/customers/${id}`)
      .set("Cookie", ops)
      .expect(200);
    expect(before.body).toEqual(
      expect.objectContaining({ verified: true, autoRemoveAt: null }),
    );

    await api()
      .delete(`/api/v1/my-reports/${exportId}`)
      .set("Cookie", owner)
      .expect(204);
    expect(await count("reports")).toBe(0);
    await database.pool.query(
      "update companies set updated_at = now() - interval '400 days'",
    );
    expect(await cleanup().emptyCompanies()).toBe(0);

    const after = await api()
      .get(`/api/v1/admin/customers/${id}`)
      .set("Cookie", ops)
      .expect(200);
    expect(after.body).toEqual(
      expect.objectContaining({
        verified: true,
        keptForCare: false,
        autoRemoveAt: null,
        reportCount: 0,
      }),
    );
    const pending = await api()
      .get("/api/v1/admin/customers?autoRemove=pending")
      .set("Cookie", ops)
      .expect(200);
    expect(pending.body.total).toBe(0);
  });

  it("hồ sơ xác minh bằng cách gắn email sau khi xuất cũng được giữ, hồ sơ chưa xác minh thì không", async () => {
    const ops = await session("ops");
    const attached = await newReport();
    const { exportId, attachToken } = await exportOnce(attached.reportCode);
    const unverified = await newReport();
    await exportOnce(unverified.reportCode);
    const owner = await login("chu@example.com");
    await api()
      .post(`/api/v1/reports/exports/${exportId}/attach`)
      .set("Cookie", owner)
      .send({ attachToken })
      .expect(200);
    const id = await companyId(attached.reportCode);
    await api()
      .delete(`/api/v1/my-reports/${exportId}`)
      .set("Cookie", owner)
      .expect(204);

    await database.pool.query(
      "update report_exports set created_at = now() - interval '8 days'",
    );
    await cleanup().unattachedExports();
    await database.pool.query(
      "update companies set updated_at = now() - interval '30 days'",
    );
    await cleanup().emptyCompanies();

    expect(
      (await rows<{ id: string }>("select id from companies")).map(
        (row) => row.id,
      ),
    ).toEqual([id]);
    const detail = await api()
      .get(`/api/v1/admin/customers/${id}`)
      .set("Cookie", ops)
      .expect(200);
    expect(detail.body.verified).toBe(true);
  });

  it("xóa hồ sơ không còn báo cáo sau 7 ngày kể từ khi bỏ hết dữ liệu chăm sóc, kèm logo", async () => {
    const ops = await session("ops");
    const day = 24 * 3_600_000;
    const { reportCode } = await newReport();
    const id = await companyId(reportCode);
    const url = `/api/v1/admin/customers/${id}`;
    await database.pool.query(
      `with logo as (
         insert into files (storage_key, kind, mime, size, sha256, referenced_at)
         values ('2026/01/logo-thu', 'logo', 'image/png', 1, repeat('a', 64), now()) returning id
       )
       update companies set logo_file_id = (select id from logo) where id = $1`,
      [id],
    );
    await api()
      .patch(url)
      .set("Cookie", ops)
      .send({ careNote: "Giữ lại" })
      .expect(200);
    await database.pool.query(
      "update reports set created_at = now() - interval '8 days'",
    );
    await cleanup().abandonedReports();
    await database.pool.query(
      "update companies set updated_at = now() - interval '30 days'",
    );
    expect(await cleanup().emptyCompanies()).toBe(0);

    const cleared = await api()
      .patch(url)
      .set("Cookie", ops)
      .send({ careNote: null })
      .expect(200);
    expect(cleared.body.keptForCare).toBe(false);
    const [row] = await rows<{ updated_at: Date }>(
      "select updated_at from companies where id = $1",
      [id],
    );
    expect(
      Date.parse(cleared.body.autoRemoveAt as string) -
        (row?.updated_at.getTime() ?? 0),
    ).toBe(7 * day);
    const pending = await api()
      .get("/api/v1/admin/customers?autoRemove=pending")
      .set("Cookie", ops)
      .expect(200);
    expect(pending.body.total).toBe(1);

    await database.pool.query(
      "update companies set updated_at = now() - interval '167 hours'",
    );
    expect(await cleanup().emptyCompanies()).toBe(0);
    await database.pool.query(
      "update companies set updated_at = now() - interval '169 hours'",
    );
    expect(await cleanup().emptyCompanies()).toBe(1);
    expect(await count("companies")).toBe(0);
    const [logo] = await rows<{ deleted_at: Date | null }>(
      "select deleted_at from files where kind = 'logo'",
    );
    expect(logo?.deleted_at).not.toBeNull();
  });

  it("nút giữ lại: hồ sơ đang giữ không bị dọn báo cáo, bản xuất, hồ sơ; bỏ giữ thì quay lại quy tắc cũ", async () => {
    const ops = await session("ops");
    const held = await newReport();
    const heldExport = await exportOnce(held.reportCode);
    const heldUnexported = await newReport();
    const plain = await newReport();
    await exportOnce(plain.reportCode);
    const heldId = await companyId(held.reportCode);
    const heldUnexportedId = await companyId(heldUnexported.reportCode);

    const turnedOn = await api()
      .patch(`/api/v1/admin/customers/${heldId}`)
      .set("Cookie", ops)
      .send({ retentionHold: true })
      .expect(200);
    expect(turnedOn.body).toEqual(
      expect.objectContaining({
        retentionHeldAt: expect.any(String),
        autoRemoveAt: null,
        keptForCare: false,
      }),
    );
    expect(turnedOn.body.exports).toEqual([
      expect.objectContaining({
        exportId: heldExport.exportId,
        expiresAt: null,
      }),
    ]);
    await api()
      .patch(`/api/v1/admin/customers/${heldUnexportedId}`)
      .set("Cookie", ops)
      .send({ retentionHold: true })
      .expect(200);

    const pending = await api()
      .get("/api/v1/admin/customers?autoRemove=pending")
      .set("Cookie", ops)
      .expect(200);
    expect(
      (pending.body.items as { id: string }[]).map((item) => item.id),
    ).toEqual([await companyId(plain.reportCode)]);
    const heldList = await api()
      .get("/api/v1/admin/customers?retentionHold=held")
      .set("Cookie", ops)
      .expect(200);
    expect(
      (heldList.body.items as { id: string }[]).map((item) => item.id).sort(),
    ).toEqual([heldId, heldUnexportedId].sort());
    await api()
      .get("/api/v1/admin/customers?retentionHold=all")
      .set("Cookie", ops)
      .expect(400);

    await database.pool.query(
      "update report_exports set created_at = now() - interval '30 days'",
    );
    await database.pool.query(
      "update reports set created_at = now() - interval '30 days'",
    );
    await cleanup().unattachedExports();
    await cleanup().abandonedReports();
    expect(await cleanup().emptyCompanies()).toBe(0);

    const left = await rows<{ code: string }>(
      "select code from reports order by code",
    );
    expect(left.map((row) => row.code).sort()).toEqual(
      [held.reportCode, heldUnexported.reportCode].sort(),
    );
    expect(await count("report_exports")).toBe(1);
    expect(await count("companies")).toBe(2);

    const turnedOff = await api()
      .patch(`/api/v1/admin/customers/${heldId}`)
      .set("Cookie", ops)
      .send({ retentionHold: false })
      .expect(200);
    expect(turnedOff.body.retentionHeldAt).toBeNull();
    expect(turnedOff.body.autoRemoveAt).not.toBeNull();
    await cleanup().unattachedExports();
    await cleanup().abandonedReports();
    expect(await count("report_exports")).toBe(0);
    expect(await count("companies")).toBe(1);
    expect(
      await rows("select 1 from companies where id = $1", [heldUnexportedId]),
    ).toHaveLength(1);

    const audit = await rows<{ action: string; meta: Record<string, unknown> }>(
      "select action, meta from audit_logs where action in ('customer.update', 'customer.retention_hold') order by created_at, id",
    );
    expect(audit.map((row) => [row.action, row.meta["held"]])).toEqual([
      ["customer.retention_hold", true],
      ["customer.retention_hold", true],
      ["customer.retention_hold", false],
    ]);
  });

  it("hồ sơ không còn báo cáo mà đang giữ thì không bị xóa sau 7 ngày, bỏ giữ thì xóa", async () => {
    const ops = await session("ops");
    const { reportCode } = await newReport();
    const id = await companyId(reportCode);
    const url = `/api/v1/admin/customers/${id}`;
    await api()
      .patch(url)
      .set("Cookie", ops)
      .send({ retentionHold: true })
      .expect(200);
    await database.pool.query(
      "update reports set owner_user_id = null, created_at = now() - interval '8 days'",
    );
    await database.pool.query("delete from reports");
    await database.pool.query(
      "update companies set updated_at = now() - interval '30 days'",
    );
    expect(await cleanup().emptyCompanies()).toBe(0);
    expect(await count("companies")).toBe(1);

    await api()
      .patch(url)
      .set("Cookie", ops)
      .send({ retentionHold: false })
      .expect(200);
    await database.pool.query(
      "update companies set updated_at = now() - interval '30 days'",
    );
    expect(await cleanup().emptyCompanies()).toBe(1);
    expect(await count("companies")).toBe(0);
  });

  it("bấm giữ lại hai lần không đổi mốc thời gian, chỉ vận hành và quản trị mới bấm được", async () => {
    const ops = await session("ops");
    const content = await session("content");
    const { reportCode } = await newReport();
    const url = `/api/v1/admin/customers/${await companyId(reportCode)}`;
    const first = await api()
      .patch(url)
      .set("Cookie", ops)
      .send({ retentionHold: true })
      .expect(200);
    const again = await api()
      .patch(url)
      .set("Cookie", ops)
      .send({ retentionHold: true })
      .expect(200);
    expect(again.body.retentionHeldAt).toBe(first.body.retentionHeldAt);
    const audit = await rows(
      "select 1 from audit_logs where action = 'customer.retention_hold'",
    );
    expect(audit).toHaveLength(1);
    await api()
      .patch(url)
      .set("Cookie", content)
      .send({ retentionHold: false })
      .expect(403);
    await api().patch(url).send({ retentionHold: false }).expect(401);
    await api()
      .patch(url)
      .set("Cookie", ops)
      .send({ retentionHold: "yes" })
      .expect(400);
  });

  it("tìm doanh nghiệp theo số điện thoại, không phân biệt dấu cách và dấu chấm", async () => {
    const ops = await session("ops");
    const first = await newReport();
    const second = await newReport();
    await database.pool.query(
      "update companies set contact_phone = '0901 234.567' where id = $1",
      [await companyId(first.reportCode)],
    );
    await database.pool.query(
      "update companies set contact_phone = '(028) 3822-1111' where id = $1",
      [await companyId(second.reportCode)],
    );

    async function search(q: string): Promise<string[]> {
      const response = await api()
        .get(`/api/v1/admin/customers?q=${encodeURIComponent(q)}`)
        .set("Cookie", ops)
        .expect(200);
      return (response.body.items as { id: string }[]).map((item) => item.id);
    }

    expect(await search("0901234567")).toEqual([
      await companyId(first.reportCode),
    ]);
    expect(await search("0901 234 567")).toEqual([
      await companyId(first.reportCode),
    ]);
    expect(await search("3822.1111")).toEqual([
      await companyId(second.reportCode),
    ]);
    expect(await search("0999999999")).toEqual([]);
    expect(await search("()")).toEqual([]);
  });

  it("cho vận hành và quản trị viên tải đúng tệp PDF, Word và ghi nhật ký từng lượt", async () => {
    const { reportCode } = await newReport();
    const { exportId } = await exportOnce(reportCode);
    const company = await companyId(reportCode);

    const pdf = await fetchFile(
      company,
      exportId,
      "pdf",
      await session("ops"),
    ).expect(200);
    expect(pdf.body).toEqual(PDF);
    expect(pdf.headers["content-type"]).toContain("application/pdf");
    expect(pdf.headers["content-disposition"]).toBe(
      "attachment; filename*=UTF-8''bao-cao.pdf",
    );
    expect(pdf.headers["cache-control"]).toBe("private, no-store");
    expect(pdf.headers["x-content-type-options"]).toBe("nosniff");

    const docx = await fetchFile(
      company,
      exportId,
      "docx",
      await session("admin"),
    ).expect(200);
    expect(docx.body).toEqual(DOCX);
    expect(docx.headers["content-disposition"]).toBe(
      "attachment; filename*=UTF-8''bao-cao.docx",
    );

    expect(await downloads()).toEqual([
      {
        entity: "company",
        entity_id: company,
        meta: { reportCode, exportId, format: "pdf" },
      },
      {
        entity: "company",
        entity_id: company,
        meta: { reportCode, exportId, format: "docx" },
      },
    ]);
  });

  it("chặn người chưa đăng nhập, khách của trang công khai và biên tập nội dung", async () => {
    const owner = await login("chu@example.com");
    const { reportCode } = await newReport(owner);
    const { exportId } = await exportOnce(reportCode, { cookie: owner });
    const company = await companyId(reportCode);

    await fetchFile(company, exportId, "pdf").expect(401);
    await fetchFile(company, exportId, "pdf", owner).expect(401);
    await fetchFile(company, exportId, "pdf", await session("content")).expect(
      403,
    );
    expect(await downloads()).toEqual([]);
  });

  it("không trả tệp của doanh nghiệp khác, định dạng lạ, tệp không có hoặc bản đã xóa", async () => {
    const ops = await session("ops");
    const first = await newReport();
    const second = await newReport();
    const { exportId } = await exportOnce(first.reportCode, { docx: null });
    const own = await companyId(first.reportCode);
    const other = await companyId(second.reportCode);

    const foreign = await fetchFile(other, exportId, "pdf", ops).expect(404);
    expect(errorCode(foreign.body)).toBe("report_not_found");
    await fetchFile(own, exportId, "exe", ops).expect(400);
    const missing = await fetchFile(own, exportId, "docx", ops).expect(404);
    expect(errorCode(missing.body)).toBe("file_not_found");

    await database.pool.query("update files set deleted_at = now()");
    const removed = await fetchFile(own, exportId, "pdf", ops).expect(404);
    expect(errorCode(removed.body)).toBe("file_not_found");

    await database.pool.query(
      "update report_exports set created_at = now() - interval '169 hours'",
    );
    await cleanup().unattachedExports();
    const expired = await fetchFile(own, exportId, "pdf", ops);
    expect(expired.status).toBe(404);
    expect(await downloads()).toEqual([]);
  });
});
