import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createDatabase } from "../src/database/client.js";
import { runMigrations } from "../src/database/migrate.js";
import {
  EVIDENCE_REVIEWER,
  type EvidenceReviewer,
  type EvidenceReviewRequest,
  type EvidenceVerdict,
} from "../src/evidence/evidence-reviewer.js";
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

class FakeReviewer implements EvidenceReviewer {
  readonly model = "fake-model";
  readonly calls: EvidenceReviewRequest[] = [];
  next: () => Promise<EvidenceVerdict> = () =>
    Promise.resolve({
      verdict: "invalid",
      confidence: 95,
      reason: "unrelated",
      note: "Ảnh không liên quan.",
    });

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

async function newReport(cookie: string): Promise<string> {
  const call = api().post("/api/v1/companies").set("Cookie", cookie);
  for (const [key, value] of Object.entries(COMPANY_FIELDS)) {
    call.field(key, value);
  }
  const response = await call.expect(200);
  return (response.body as { reportCode: string }).reportCode;
}

async function firstQuestionCode(): Promise<string> {
  const result = await database.pool.query<{ code: string }>(
    "select code from questions order by code limit 1",
  );
  return result.rows[0]?.code ?? "";
}

interface OwnerItem {
  id: string;
  review: { status: string; reason: string | null };
}

async function settle(
  cookie: string,
  reportCode: string,
): Promise<OwnerItem[]> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const list = await api()
      .get(`/api/v1/evidence?reportCode=${reportCode}`)
      .set("Cookie", cookie)
      .expect(200);
    const items = (list.body as { evidence: OwnerItem[] }).evidence;
    if (items.every((item) => item.review.status !== "pending")) {
      return items;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Kiểm tra minh chứng không kết thúc");
}

async function uploadRejected(): Promise<{
  owner: string;
  reportCode: string;
  id: string;
}> {
  const owner = await login("chu@example.com");
  const reportCode = await newReport(owner);
  await api()
    .post("/api/v1/evidence")
    .set("Cookie", owner)
    .field("reportCode", reportCode)
    .field("questionCode", await firstQuestionCode())
    .attach("file", PDF, { filename: "mc.pdf" })
    .expect(200);
  await api()
    .post("/api/v1/evidence/reviews")
    .set("Cookie", owner)
    .send({ reportCode })
    .expect(200);
  const [item] = await settle(owner, reportCode);
  return { owner, reportCode, id: item?.id ?? "" };
}

describe("Quản trị minh chứng", () => {
  beforeAll(async () => {
    fake = new FakeReviewer();
    database = await createTemporaryDatabase();
    await runMigrations(database.pool);
    storageDir = await mkdtemp(join(tmpdir(), "esg-storage-"));
    testApp = await createTestApp(
      database.url,
      { STORAGE_DIR: storageDir, GEMINI_API_KEY: "khoa-thu-nghiem" },
      [{ token: EVIDENCE_REVIEWER, value: fake }],
    );
  });
  afterAll(async () => {
    await testApp.close();
    await database.drop();
    await rm(storageDir, { recursive: true, force: true });
  });
  beforeEach(async () => {
    await resetState(database.pool);
    await importQuestionBank(createDatabase(database.pool), {
      source: QUESTION_BANK_XLSX,
      publish: true,
    });
    fake.calls.length = 0;
    fake.next = () =>
      Promise.resolve({
        verdict: "invalid",
        confidence: 95,
        reason: "unrelated",
        note: "Ảnh không liên quan.",
      });
  });

  it("quản trị viên và vận hành xem được, biên tập nội dung thì không", async () => {
    const ops = await adminSession(testApp.app, database.pool, "ops");
    const content = await adminSession(testApp.app, database.pool, "content");
    await api().get("/api/v1/admin/evidence").expect(401);
    await api()
      .get("/api/v1/admin/evidence")
      .set("Cookie", content)
      .expect(403);
    await api().get("/api/v1/admin/evidence").set("Cookie", ops).expect(200);
  });

  it("liệt kê tệp kèm kết quả AI, câu hỏi, doanh nghiệp và lọc theo kết quả", async () => {
    const { reportCode, id } = await uploadRejected();
    const ops = await adminSession(testApp.app, database.pool, "ops");

    const all = await api()
      .get("/api/v1/admin/evidence")
      .set("Cookie", ops)
      .expect(200);
    expect(all.body.total).toBe(1);
    expect(all.body.counts).toEqual({
      valid: 0,
      invalid: 1,
      unchecked: 0,
      pending: 0,
    });
    expect(all.body.items[0]).toMatchObject({
      id,
      reportCode,
      companyName: "Công ty ABC",
      name: "mc.pdf",
      ai: {
        status: "invalid",
        reason: "unrelated",
        confidence: 95,
        note: "Ảnh không liên quan.",
      },
      override: null,
      effective: { status: "invalid", reason: "unrelated" },
    });
    expect(typeof all.body.items[0].questionText).toBe("string");

    const valid = await api()
      .get("/api/v1/admin/evidence?result=valid")
      .set("Cookie", ops)
      .expect(200);
    expect(valid.body.total).toBe(0);
    const searched = await api()
      .get("/api/v1/admin/evidence?q=ABC")
      .set("Cookie", ops)
      .expect(200);
    expect(searched.body.total).toBe(1);
    const miss = await api()
      .get("/api/v1/admin/evidence?q=khong-co")
      .set("Cookie", ops)
      .expect(200);
    expect(miss.body.total).toBe(0);
  });

  it("ghi đè thành hợp lệ: người dùng thấy hợp lệ, kiểm tra lại không đè, có nhật ký", async () => {
    const { owner, reportCode, id } = await uploadRejected();
    const ops = await adminSession(testApp.app, database.pool, "ops");

    await api()
      .put(`/api/v1/admin/evidence/${id}/override`)
      .set("Cookie", ops)
      .send({ status: "valid", note: "" })
      .expect(400);
    const done = await api()
      .put(`/api/v1/admin/evidence/${id}/override`)
      .set("Cookie", ops)
      .send({ status: "valid", note: "Đã xem hóa đơn, đúng nội dung." })
      .expect(200);
    expect(done.body.effective).toEqual({ status: "valid", reason: null });
    expect(done.body.override).toMatchObject({
      status: "valid",
      note: "Đã xem hóa đơn, đúng nội dung.",
      adminName: "Tên ops",
    });
    expect(done.body.ai.status).toBe("invalid");

    const [seen] = await settle(owner, reportCode);
    expect(seen?.review).toEqual({ status: "valid", reason: null });

    const callsBefore = fake.calls.length;
    await api()
      .post(`/api/v1/evidence/${id}/recheck`)
      .set("Cookie", owner)
      .expect(200);
    expect(fake.calls.length).toBe(callsBefore);
    const [after] = await settle(owner, reportCode);
    expect(after?.review).toEqual({ status: "valid", reason: null });

    const logs = await database.pool.query<{ action: string }>(
      "select action from audit_logs where entity = 'evidence' order by created_at",
    );
    expect(logs.rows.map((row) => row.action)).toEqual(["evidence.override"]);
  });

  it("ghi đè không hợp lệ hiện lý do của nhân viên; bỏ ghi đè thì quay lại kết quả AI", async () => {
    const { owner, reportCode, id } = await uploadRejected();
    const ops = await adminSession(testApp.app, database.pool, "ops");
    fake.next = () =>
      Promise.resolve({
        verdict: "valid",
        confidence: 90,
        reason: null,
        note: "ok",
      });
    await api()
      .post("/api/v1/evidence")
      .set("Cookie", owner)
      .field("reportCode", reportCode)
      .field("questionCode", await firstQuestionCode())
      .attach("file", PDF, { filename: "tot.pdf" })
      .expect(200);
    await api()
      .post("/api/v1/evidence/reviews")
      .set("Cookie", owner)
      .send({ reportCode })
      .expect(200);
    const items = await settle(owner, reportCode);
    const good = items.find((item) => item.id !== id);

    await api()
      .put(`/api/v1/admin/evidence/${good?.id}/override`)
      .set("Cookie", ops)
      .send({ status: "invalid", note: "Tệp là bản mẫu trên mạng." })
      .expect(200);
    const rejected = await settle(owner, reportCode);
    expect(rejected.find((item) => item.id === good?.id)?.review).toEqual({
      status: "invalid",
      reason: "admin_rejected",
    });

    const cleared = await api()
      .put(`/api/v1/admin/evidence/${good?.id}/override`)
      .set("Cookie", ops)
      .send({ status: null })
      .expect(200);
    expect(cleared.body.override).toBeNull();
    expect(cleared.body.effective).toEqual({ status: "valid", reason: null });

    const overridden = await api()
      .get("/api/v1/admin/evidence?overridden=yes")
      .set("Cookie", ops)
      .expect(200);
    expect(overridden.body.total).toBe(0);
  });

  it("tải tệp có nhật ký; mã không tồn tại trả 404", async () => {
    const { id } = await uploadRejected();
    const ops = await adminSession(testApp.app, database.pool, "ops");
    const file = await api()
      .get(`/api/v1/admin/evidence/${id}/file`)
      .set("Cookie", ops)
      .expect(200);
    expect(file.headers["content-type"]).toContain("application/pdf");
    expect(file.headers["content-disposition"]).toContain("attachment");
    await api()
      .get("/api/v1/admin/evidence/018f0000-0000-7000-8000-000000000000/file")
      .set("Cookie", ops)
      .expect(404);
    const logs = await database.pool.query<{ action: string }>(
      "select action from audit_logs where action = 'evidence.download'",
    );
    expect(logs.rows).toHaveLength(1);
  });

  it("xóa tệp minh chứng thì dòng kiểm tra và ghi đè biến mất theo", async () => {
    const { owner, id } = await uploadRejected();
    const ops = await adminSession(testApp.app, database.pool, "ops");
    await api()
      .put(`/api/v1/admin/evidence/${id}/override`)
      .set("Cookie", ops)
      .send({ status: "valid", note: "Đã xem, đúng." })
      .expect(200);
    await api()
      .delete(`/api/v1/evidence/${id}`)
      .set("Cookie", owner)
      .expect(204);
    const left = await database.pool.query("select 1 from evidence_reviews");
    expect(left.rowCount).toBe(0);
  });

  it("công tắc và giới hạn trên trang quản trị có hiệu lực ngay, để trống thì về mặc định", async () => {
    const admin = await adminSession(testApp.app, database.pool, "admin");
    const initial = await api()
      .get("/api/v1/admin/settings")
      .set("Cookie", admin)
      .expect(200);
    expect(initial.body).toMatchObject({
      evidenceAiEnabled: true,
      evidenceAiDailyLimit: 2000,
      evidenceAiUserDailyLimit: 300,
      evidenceAiIpDailyLimit: 300,
      evidenceAiSpacingMs: 4500,
      evidenceAiModels: ["gemini-3.5-flash-lite"],
      defaults: {
        evidenceAiEnabled: true,
        evidenceAiDailyLimit: 2000,
        evidenceAiUserDailyLimit: 300,
        evidenceAiIpDailyLimit: 300,
        evidenceAiSpacingMs: 4500,
        evidenceAiModels: ["gemini-3.5-flash-lite"],
      },
    });

    const off = await api()
      .patch("/api/v1/admin/settings")
      .set("Cookie", admin)
      .send({ evidenceAiEnabled: false })
      .expect(200);
    expect(off.body.evidenceAiEnabled).toBe(false);
    const owner = await login("chu@example.com");
    const reportCode = await newReport(owner);
    const created = await api()
      .post("/api/v1/evidence")
      .set("Cookie", owner)
      .field("reportCode", reportCode)
      .field("questionCode", await firstQuestionCode())
      .attach("file", PDF, { filename: "mc.pdf" })
      .expect(200);
    expect(created.body.review).toEqual({
      status: "unchecked",
      reason: "ai_unavailable",
    });
    expect(fake.calls).toHaveLength(0);

    await api()
      .patch("/api/v1/admin/settings")
      .set("Cookie", admin)
      .send({ evidenceAiEnabled: null, evidenceAiUserDailyLimit: 1 })
      .expect(200);
    await api()
      .post("/api/v1/evidence")
      .set("Cookie", owner)
      .field("reportCode", reportCode)
      .field("questionCode", await firstQuestionCode())
      .attach("file", PDF, { filename: "b.pdf" })
      .expect(200);
    const started = await api()
      .post("/api/v1/evidence/reviews")
      .set("Cookie", owner)
      .send({ reportCode })
      .expect(200);
    expect(started.body).toEqual({ queued: 0, reserved: false });
    const items = await settle(owner, reportCode);
    expect(items.map((item) => item.review.reason)).toEqual([
      "ai_quota",
      "ai_quota",
    ]);
    expect(fake.calls).toHaveLength(0);

    await api()
      .patch("/api/v1/admin/settings")
      .set("Cookie", admin)
      .send({ evidenceAiUserDailyLimit: 20000 })
      .expect(400);
    const reset = await api()
      .patch("/api/v1/admin/settings")
      .set("Cookie", admin)
      .send({ evidenceAiUserDailyLimit: null })
      .expect(200);
    expect(reset.body.evidenceAiUserDailyLimit).toBe(300);
  });
});
