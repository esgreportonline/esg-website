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
import { adminSession } from "./helpers/admin-session.js";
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

let database: TemporaryDatabase;
let testApp: TestApp;
let storageDir: string;
let fake: FakeReviewer;

function api() {
  return request(testApp.app.getHttpServer());
}

async function used(scope: string): Promise<number> {
  const result = await database.pool.query<{ used: number }>(
    "select coalesce(sum(used), 0)::int as used from usage_budgets where scope = $1",
    [scope],
  );
  return result.rows[0]?.used ?? 0;
}

async function questionCode(): Promise<string> {
  const result = await database.pool.query<{ code: string }>("select code from questions order by code limit 1");
  return result.rows[0]?.code ?? "";
}

async function startScreen(count: number): Promise<{ reserved: boolean; ticket: string | null }> {
  const response = await api().post("/api/v1/evidence/screen/start").send({ count }).expect(200);
  return response.body as { reserved: boolean; ticket: string | null };
}

function screen(ticket: string, code: string) {
  return api()
    .post("/api/v1/evidence/screen")
    .field("ticket", ticket)
    .field("questionCode", code)
    .attach("file", PDF, { filename: "mc.pdf" });
}

async function launch(overrides: Record<string, string>): Promise<void> {
  database = await createTemporaryDatabase();
  await runMigrations(database.pool);
  storageDir = await mkdtemp(join(tmpdir(), "esg-storage-"));
  fake = new FakeReviewer();
  testApp = await createTestApp(
    database.url,
    { STORAGE_DIR: storageDir, GEMINI_API_KEY: "khoa-thu-nghiem", ...overrides },
    [{ token: EVIDENCE_REVIEWER, value: fake }],
  );
}

async function shutdown(): Promise<void> {
  await testApp.close();
  await database.drop();
  await rm(storageDir, { recursive: true, force: true });
}

async function reset(): Promise<void> {
  await resetState(database.pool);
  await importQuestionBank(createDatabase(database.pool), { source: QUESTION_BANK_XLSX, publish: true });
  fake.calls.length = 0;
  fake.next = () => Promise.resolve({ verdict: "valid", confidence: 90, reason: null, note: "Phù hợp." });
}

describe("kiểm tra minh chứng khi chưa đăng nhập", () => {
  beforeAll(async () => {
    await launch({ EVIDENCE_AI_IP_DAILY_LIMIT: "3" });
  });
  afterAll(shutdown);
  beforeEach(reset);

  it("giữ chỗ, kiểm tra từng tệp, không lưu tệp, hoàn lại phần chưa dùng khi kết thúc", async () => {
    const started = await startScreen(3);
    expect(started.reserved).toBe(true);
    expect(await used("evidence_review_ip")).toBe(3);
    expect(await used("evidence_review")).toBe(3);

    const result = await screen(started.ticket ?? "", await questionCode()).expect(200);
    expect(result.body).toEqual({ status: "valid", reason: null });
    expect(fake.calls).toHaveLength(1);

    await api().post("/api/v1/evidence/screen/finish").send({ ticket: started.ticket }).expect(204);
    expect(await used("evidence_review_ip")).toBe(1);
    expect(await used("evidence_review")).toBe(1);
    const stored = await database.pool.query("select 1 from evidence_files");
    expect(stored.rowCount).toBe(0);
    await api()
      .post("/api/v1/evidence/screen/finish")
      .send({ ticket: started.ticket })
      .expect(403);
  });

  it("không đủ hạn mức cho cả đợt thì không giữ chỗ và không kiểm tra tệp nào", async () => {
    const refused = await startScreen(4);

    expect(refused).toMatchObject({ reserved: false, ticket: null, reason: "ai_quota" });
    expect(await used("evidence_review_ip")).toBe(0);
    expect(await used("evidence_review")).toBe(0);
  });

  it("phiếu giả, sai chữ ký hoặc hết lượt bị từ chối", async () => {
    const started = await startScreen(1);
    const ticket = started.ticket ?? "";
    const forged = `${ticket.slice(0, -4)}0000`;

    await screen(forged, await questionCode()).expect(403);
    await screen("abc.1.99999999999999.deadbeef", await questionCode()).expect(403);
    await screen(ticket, await questionCode()).expect(200);
    await screen(ticket, await questionCode()).expect(403);
    expect(fake.calls).toHaveLength(1);
  });

  it("AI hết hạn mức thì ghi ai_quota và hoàn lại lượt khi kết thúc", async () => {
    const started = await startScreen(1);
    fake.next = () => Promise.reject(new EvidenceReviewerError("429", true));

    const result = await screen(started.ticket ?? "", await questionCode()).expect(200);
    expect(result.body).toEqual({ status: "unchecked", reason: "ai_quota" });

    await api().post("/api/v1/evidence/screen/finish").send({ ticket: started.ticket }).expect(204);
    expect(await used("evidence_review_ip")).toBe(0);
  });

  it("tệp sai định dạng và mã câu hỏi sai trả 400", async () => {
    const started = await startScreen(2);

    await api()
      .post("/api/v1/evidence/screen")
      .field("ticket", started.ticket ?? "")
      .field("questionCode", await questionCode())
      .attach("file", Buffer.from("khong phai tep"), { filename: "a.pdf" })
      .expect(400);
    await screen(started.ticket ?? "", "KHONG-CO").expect(400);
    expect(fake.calls).toHaveLength(0);
  });
});

describe("hạn mức và model trên trang quản trị", () => {
  beforeAll(async () => {
    await launch({});
  });
  afterAll(shutdown);
  beforeEach(reset);

  it("danh sách model, giãn nhịp và hạn mức IP có hiệu lực ngay, để trống thì về mặc định", async () => {
    const admin = await adminSession(testApp.app, database.pool, "admin");

    const changed = await api()
      .patch("/api/v1/admin/settings")
      .set("Cookie", admin)
      .send({
        evidenceAiModels: ["gemini-a", "gemini-b"],
        evidenceAiSpacingMs: 1000,
        evidenceAiIpDailyLimit: 2,
      })
      .expect(200);
    expect(changed.body).toMatchObject({
      evidenceAiModels: ["gemini-a", "gemini-b"],
      evidenceAiSpacingMs: 1000,
      evidenceAiIpDailyLimit: 2,
    });
    expect((await startScreen(3)).reserved).toBe(false);
    expect((await startScreen(2)).reserved).toBe(true);

    await api()
      .patch("/api/v1/admin/settings")
      .set("Cookie", admin)
      .send({ evidenceAiModels: ["gemini-a", "gemini-a"] })
      .expect(400);
    await api()
      .patch("/api/v1/admin/settings")
      .set("Cookie", admin)
      .send({ evidenceAiModels: ["Bad Name!"] })
      .expect(400);
    await api()
      .patch("/api/v1/admin/settings")
      .set("Cookie", admin)
      .send({ evidenceAiSpacingMs: 999_999 })
      .expect(400);

    const reset = await api()
      .patch("/api/v1/admin/settings")
      .set("Cookie", admin)
      .send({ evidenceAiModels: null, evidenceAiSpacingMs: null, evidenceAiIpDailyLimit: null })
      .expect(200);
    const defaults = reset.body.defaults as Record<string, unknown>;
    expect(reset.body).toMatchObject({
      evidenceAiModels: defaults.evidenceAiModels,
      evidenceAiSpacingMs: defaults.evidenceAiSpacingMs,
      evidenceAiIpDailyLimit: defaults.evidenceAiIpDailyLimit,
    });
    expect(defaults.evidenceAiSpacingMs).toBe(4500);
  });
});
