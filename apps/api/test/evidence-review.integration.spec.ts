import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createDatabase } from "../src/database/client.js";
import { runMigrations } from "../src/database/migrate.js";
import {
  EVIDENCE_REVIEWER,
  EvidenceReviewerError,
  type EvidenceReviewer,
  type EvidenceReviewRequest,
  type EvidenceVerdict,
} from "../src/evidence/evidence-reviewer.js";
import { importQuestionBank } from "../src/question-bank/import-question-bank.js";
import { QUESTION_BANK_XLSX } from "../src/question-bank/question-bank-fixture.js";
import { createTestApp, resetState, type TestApp } from "./helpers/create-test-app.js";
import { createTemporaryDatabase, type TemporaryDatabase } from "./helpers/test-database.js";

class FakeReviewer implements EvidenceReviewer {
  readonly model = "fake-model";
  readonly calls: EvidenceReviewRequest[] = [];
  next: () => Promise<EvidenceVerdict> = () =>
    Promise.resolve({ verdict: "valid", confidence: 90, reason: null, note: "Phù hợp." });

  review(input: EvidenceReviewRequest): Promise<EvidenceVerdict> {
    this.calls.push(input);
    return this.next();
  }
}

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n");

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

let database: TemporaryDatabase;
let testApp: TestApp;
let storageDir: string;
let fake: FakeReviewer;

function api() {
  return request(testApp.app.getHttpServer());
}

async function rows<T extends Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await database.pool.query<T>(sql, params)).rows;
}

async function login(email: string): Promise<string> {
  await api().post("/api/v1/auth/email/request").send({ email, locale: "vi" }).expect(200);
  const verified = await api()
    .post("/api/v1/auth/email/verify")
    .send({ email, code: testApp.mail.lastCode() })
    .expect(200);
  const cookies = verified.headers["set-cookie"] as unknown as string[];
  return cookies.map((cookie) => cookie.split(";")[0]).join("; ");
}

async function newReport(cookie: string): Promise<string> {
  const call = api().post("/api/v1/companies").set("Cookie", cookie);
  for (const [key, value] of Object.entries(COMPANY_FIELDS)) {
    call.field(key, value);
  }
  const response = await call.expect(200);
  return (response.body as { reportCode: string }).reportCode;
}

async function firstQuestion(): Promise<{ code: string; text: string }> {
  const [row] = await rows<{ code: string; text: string }>("select code, text from questions order by code limit 1");
  return { code: row?.code ?? "", text: row?.text ?? "" };
}

function upload(cookie: string, reportCode: string, questionCode: string, name = "mc.pdf") {
  return api()
    .post("/api/v1/evidence")
    .set("Cookie", cookie)
    .field("reportCode", reportCode)
    .field("questionCode", questionCode)
    .attach("file", PDF, { filename: name });
}

async function startReviews(cookie: string, reportCode: string): Promise<{ queued: number; reserved: boolean }> {
  const response = await api().post("/api/v1/evidence/reviews").set("Cookie", cookie).send({ reportCode }).expect(200);
  return response.body as { queued: number; reserved: boolean };
}

interface ListedEvidence {
  id: string;
  review: { status: string; reason: string | null };
}

async function settle(cookie: string, reportCode: string): Promise<ListedEvidence[]> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const list = await api().get(`/api/v1/evidence?reportCode=${reportCode}`).set("Cookie", cookie).expect(200);
    const items = (list.body as { evidence: ListedEvidence[] }).evidence;
    if (items.every((item) => item.review.status !== "pending")) {
      return items;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Kiểm tra minh chứng không kết thúc");
}

async function start(overrides: Record<string, string>, reviewer: EvidenceReviewer | null): Promise<void> {
  database = await createTemporaryDatabase();
  await runMigrations(database.pool);
  storageDir = await mkdtemp(join(tmpdir(), "esg-storage-"));
  testApp = await createTestApp(
    database.url,
    { STORAGE_DIR: storageDir, ...overrides },
    reviewer === null ? [] : [{ token: EVIDENCE_REVIEWER, value: reviewer }],
  );
}

async function stop(): Promise<void> {
  await testApp.close();
  await database.drop();
  await rm(storageDir, { recursive: true, force: true });
}

async function reset(): Promise<void> {
  await resetState(database.pool);
  await importQuestionBank(createDatabase(database.pool), { source: QUESTION_BANK_XLSX, publish: true });
}

describe("AI kiểm tra minh chứng", () => {
  beforeAll(async () => {
    fake = new FakeReviewer();
    await start({ GEMINI_API_KEY: "khoa-thu-nghiem" }, fake);
  });
  afterAll(stop);
  beforeEach(async () => {
    await reset();
    fake.calls.length = 0;
    fake.next = () => Promise.resolve({ verdict: "valid", confidence: 90, reason: null, note: "Phù hợp." });
  });

  it("tải lên chỉ giữ tệp chờ kiểm tra; bấm tạo báo cáo mới gọi AI một lượt", async () => {
    const owner = await login("chu@example.com");
    const reportCode = await newReport(owner);
    const question = await firstQuestion();

    const created = await upload(owner, reportCode, question.code).expect(200);
    expect(created.body.review).toEqual({ status: "unchecked", reason: "awaiting_report" });
    expect(fake.calls).toHaveLength(0);

    expect(await startReviews(owner, reportCode)).toEqual({ queued: 1, reserved: true });

    const [item] = await settle(owner, reportCode);
    expect(item?.review).toEqual({ status: "valid", reason: null });
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]?.questionText).toBe(question.text);
    expect(fake.calls[0]?.mime).toBe("application/pdf");
    expect(Buffer.compare(fake.calls[0]?.data ?? Buffer.alloc(0), PDF)).toBe(0);
    const [review] = await rows<{ status: string; confidence: number; note: string; model: string; attempts: number }>(
      "select status, confidence, note, model, attempts from evidence_reviews",
    );
    expect(review).toEqual({ status: "valid", confidence: 90, note: "Phù hợp.", model: "fake-model", attempts: 1 });
  });

  it("AI chắc chắn không hợp lệ thì ghi lý do; chưa chắc thì vẫn chấp nhận", async () => {
    const owner = await login("chu@example.com");
    const reportCode = await newReport(owner);
    const question = await firstQuestion();

    fake.next = () => Promise.resolve({ verdict: "invalid", confidence: 92, reason: "unrelated", note: "Ảnh không liên quan." });
    await upload(owner, reportCode, question.code).expect(200);
    await startReviews(owner, reportCode);
    await settle(owner, reportCode);
    fake.next = () => Promise.resolve({ verdict: "invalid", confidence: 40, reason: "unrelated", note: "Không chắc." });
    await upload(owner, reportCode, question.code, "b.pdf").expect(200);
    await startReviews(owner, reportCode);

    const items = await settle(owner, reportCode);
    expect(items.map((item) => item.review)).toEqual([
      { status: "invalid", reason: "unrelated" },
      { status: "valid", reason: null },
    ]);
  });

  it("hết hạn mức Gemini thì ghi chưa kiểm tra được và lý do ai_quota", async () => {
    const owner = await login("chu@example.com");
    const reportCode = await newReport(owner);
    const question = await firstQuestion();
    fake.next = () => Promise.reject(new EvidenceReviewerError("429", true));

    await upload(owner, reportCode, question.code).expect(200);
    await startReviews(owner, reportCode);

    const [item] = await settle(owner, reportCode);
    expect(item?.review).toEqual({ status: "unchecked", reason: "ai_quota" });
    expect(fake.calls).toHaveLength(1);
  });

  it("lỗi AI thì thử lại một lần rồi ghi ai_error", async () => {
    const owner = await login("chu@example.com");
    const reportCode = await newReport(owner);
    const question = await firstQuestion();
    fake.next = () => Promise.reject(new EvidenceReviewerError("503"));

    await upload(owner, reportCode, question.code).expect(200);
    await startReviews(owner, reportCode);

    const [item] = await settle(owner, reportCode);
    expect(item?.review).toEqual({ status: "unchecked", reason: "ai_error" });
    expect(fake.calls).toHaveLength(2);
  }, 20_000);

  it("kiểm tra lại: đổi kết quả, giới hạn 5 lần và chỉ chủ báo cáo được gọi", async () => {
    const owner = await login("chu@example.com");
    const reportCode = await newReport(owner);
    const question = await firstQuestion();
    fake.next = () => Promise.resolve({ verdict: "invalid", confidence: 90, reason: "blank_or_unreadable", note: "Trống." });
    const created = await upload(owner, reportCode, question.code).expect(200);
    await startReviews(owner, reportCode);
    await settle(owner, reportCode);

    fake.next = () => Promise.resolve({ verdict: "valid", confidence: 85, reason: null, note: "Ổn." });
    const again = await api().post(`/api/v1/evidence/${created.body.id}/recheck`).set("Cookie", owner).expect(200);
    expect(again.body.review).toEqual({ status: "pending", reason: null });
    const [item] = await settle(owner, reportCode);
    expect(item?.review.status).toBe("valid");

    const other = await login("khac@example.com");
    await api().post(`/api/v1/evidence/${created.body.id}/recheck`).set("Cookie", other).expect(404);

    await database.pool.query("update evidence_reviews set attempts = 5");
    const over = await api().post(`/api/v1/evidence/${created.body.id}/recheck`).set("Cookie", owner).expect(409);
    expect(over.body.error.code).toBe("evidence_review_limit");
  });

  it("xóa minh chứng thì xóa luôn kết quả kiểm tra; xóa báo cáo cũng vậy", async () => {
    const owner = await login("chu@example.com");
    const reportCode = await newReport(owner);
    const question = await firstQuestion();
    const created = await upload(owner, reportCode, question.code).expect(200);
    await startReviews(owner, reportCode);
    await settle(owner, reportCode);
    expect((await rows("select 1 from evidence_reviews")).length).toBe(1);

    await api().delete(`/api/v1/evidence/${created.body.id}`).set("Cookie", owner).expect(204);
    expect((await rows("select 1 from evidence_reviews")).length).toBe(0);

    await upload(owner, reportCode, question.code, "c.pdf").expect(200);
    await startReviews(owner, reportCode);
    await settle(owner, reportCode);
    await database.pool.query("delete from reports");
    expect((await rows("select 1 from evidence_reviews")).length).toBe(0);
  });

  it("kết quả đang chờ quá 5 phút (máy chủ khởi động lại giữa chừng) được chuyển thành ai_error", async () => {
    const owner = await login("chu@example.com");
    const reportCode = await newReport(owner);
    const question = await firstQuestion();
    await upload(owner, reportCode, question.code).expect(200);
    await startReviews(owner, reportCode);
    await settle(owner, reportCode);
    await database.pool.query(
      "update evidence_reviews set status = 'pending', reason = null, updated_at = now() - interval '10 minutes'",
    );

    const [item] = await settle(owner, reportCode);

    expect(item?.review).toEqual({ status: "unchecked", reason: "ai_error" });
  });
});

describe("giới hạn lượt AI theo người dùng", () => {
  beforeAll(async () => {
    fake = new FakeReviewer();
    await start({ GEMINI_API_KEY: "khoa-thu-nghiem", EVIDENCE_AI_USER_DAILY_LIMIT: "1" }, fake);
  });
  afterAll(stop);
  beforeEach(reset);

  it("không đủ hạn mức cho cả báo cáo thì không kiểm tra tệp nào, tất cả ghi ai_quota và không gọi AI", async () => {
    const owner = await login("chu@example.com");
    const reportCode = await newReport(owner);
    const question = await firstQuestion();

    await upload(owner, reportCode, question.code).expect(200);
    await upload(owner, reportCode, question.code, "b.pdf").expect(200);

    expect(await startReviews(owner, reportCode)).toEqual({ queued: 0, reserved: false });

    const items = await settle(owner, reportCode);
    expect(items.map((item) => item.review)).toEqual([
      { status: "unchecked", reason: "ai_quota" },
      { status: "unchecked", reason: "ai_quota" },
    ]);
    expect(fake.calls).toHaveLength(0);
    const [budget] = await rows<{ used: number }>("select used from usage_budgets where scope = 'evidence_review_user'");
    expect(budget?.used ?? 0).toBe(0);
  });

  it("đủ hạn mức thì kiểm tra hết các tệp của báo cáo", async () => {
    const owner = await login("chu@example.com");
    const reportCode = await newReport(owner);
    const question = await firstQuestion();

    await upload(owner, reportCode, question.code).expect(200);

    expect(await startReviews(owner, reportCode)).toEqual({ queued: 1, reserved: true });
    const items = await settle(owner, reportCode);
    expect(items.map((item) => item.review.status)).toEqual(["valid"]);
    expect(fake.calls).toHaveLength(1);
    const [budget] = await rows<{ used: number }>("select used from usage_budgets where scope = 'evidence_review_user'");
    expect(budget?.used).toBe(1);
  });
});

describe("chưa cấu hình AI", () => {
  beforeAll(async () => {
    await start({}, null);
  });
  afterAll(stop);
  beforeEach(reset);

  it("tải lên vẫn thành công, kết quả là chưa kiểm tra (ai_unavailable); tệp cũ chưa có dòng kiểm tra cũng vậy", async () => {
    const owner = await login("chu@example.com");
    const reportCode = await newReport(owner);
    const question = await firstQuestion();

    const created = await upload(owner, reportCode, question.code).expect(200);
    expect(created.body.review).toEqual({ status: "unchecked", reason: "ai_unavailable" });

    await database.pool.query("delete from evidence_reviews");
    const [item] = await settle(owner, reportCode);
    expect(item?.review).toEqual({ status: "unchecked", reason: "ai_unavailable" });
  });
});
