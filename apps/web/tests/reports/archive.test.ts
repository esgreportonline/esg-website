import assert from "node:assert/strict";
import { after, beforeEach, describe, it } from "node:test";

import { DEFAULT_REPORT_THEME, EMPTY_PLAN, buildReportSnapshot } from "@esg/shared";

import { ApiError } from "../../src/lib/api-client";
import { archiveReport } from "../../src/features/survey/lib/report-archive";
import type { ArchiveInput } from "../../src/features/survey/lib/report-archive";

const realFetch = globalThis.fetch;

interface Captured {
  url: string;
  method: string | undefined;
  body: FormData;
}

let captured: Captured[];
let respond: () => Response;

function pdf(size: number): Blob {
  const bytes = new Uint8Array(size);
  bytes.set(Buffer.from("%PDF-1.7\n"));
  return new Blob([bytes], { type: "application/pdf" });
}

function docx(size: number): Blob {
  const bytes = new Uint8Array(size);
  bytes.set([0x50, 0x4b, 0x03, 0x04]);
  return new Blob([bytes]);
}

function input(overrides: Partial<ArchiveInput> = {}): ArchiveInput {
  return {
    reportCode: "ESG-20261117-AB12",
    claimToken: null,
    pdf: { name: "bao-cao.pdf", blob: pdf(100) },
    docx: { name: "bao-cao.docx", blob: docx(100) },
    locale: "vi",
    isDraft: true,
    isBrandTheme: false,
    snapshot: buildReportSnapshot({
      company: { name: "ABC" },
      answers: { "C-001": { value: "yes", number: "", description: "" } },
      plan: EMPTY_PLAN,
      theme: DEFAULT_REPORT_THEME,
      locale: "vi",
      savedAt: "2026-11-17T03:00:00.000Z",
    }),
    ...overrides,
  };
}

function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

after(() => {
  globalThis.fetch = realFetch;
});

beforeEach(() => {
  captured = [];
  respond = () =>
    json({
      exportId: "RX-20261117-ABCDEF",
      reportCode: "ESG-20261117-AB12",
      attachToken: "attach-token-value",
      claimToken: "claim-token-value",
    });
  globalThis.fetch = (async (target: string | URL | Request, init?: RequestInit) => {
    const url = typeof target === "string" ? target : target instanceof URL ? target.href : target.url;
    captured.push({ url, method: init?.method, body: init?.body as FormData });
    return respond();
  }) as typeof fetch;
});

describe("archiveReport", () => {
  it("sends both files and the fields in one multipart request", async () => {
    const result = await archiveReport(input({ claimToken: "old-claim" }));
    assert.equal(captured.length, 1);
    const call = captured[0];
    assert.ok(call);
    assert.equal(call.url, "/api/v1/reports/exports");
    assert.equal(call.method, "POST");
    assert.equal(call.body.get("reportCode"), "ESG-20261117-AB12");
    assert.equal(call.body.get("claimToken"), "old-claim");
    assert.equal(call.body.get("status"), "draft");
    assert.equal(call.body.get("theme"), "default");
    assert.equal(call.body.get("locale"), "vi");
    assert.ok(call.body.get("pdf") instanceof Blob);
    assert.ok(call.body.get("docx") instanceof Blob);
    assert.equal(typeof call.body.get("snapshot"), "string");
    assert.deepEqual(result, {
      exportId: "RX-20261117-ABCDEF",
      reportCode: "ESG-20261117-AB12",
      attachToken: "attach-token-value",
      claimToken: "claim-token-value",
    });
  });

  it("omits the claim token when there is none and maps complete and brand", async () => {
    await archiveReport(input({ isDraft: false, isBrandTheme: true }));
    const body = captured[0]?.body;
    assert.ok(body);
    assert.equal(body.has("claimToken"), false);
    assert.equal(body.get("status"), "complete");
    assert.equal(body.get("theme"), "brand");
  });

  it("returns null tokens for an already owned report", async () => {
    respond = () =>
      json({
        exportId: "RX-20261117-ABCDEF",
        reportCode: "ESG-20261117-AB12",
        attachToken: null,
        claimToken: null,
      });
    const result = await archiveReport(input());
    assert.equal(result.attachToken, null);
    assert.equal(result.claimToken, null);
  });

  it("rejects empty files before sending anything", async () => {
    await assert.rejects(
      () => archiveReport(input({ pdf: { name: "a.pdf", blob: new Blob([]) } })),
      (error: unknown) => error instanceof ApiError,
    );
    assert.equal(captured.length, 0);
  });

  it("surfaces the API error code", async () => {
    respond = () => json({ error: { code: "invalid_claim_token", message: "x" } }, 403);
    await assert.rejects(
      () => archiveReport(input()),
      (error: unknown) => error instanceof ApiError && error.code === "invalid_claim_token",
    );
  });

  it("fails on a malformed success payload", async () => {
    respond = () => json({ ok: true });
    await assert.rejects(() => archiveReport(input()));
  });
});
