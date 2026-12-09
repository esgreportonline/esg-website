import type { ReportArchiveLocale } from "@esg/shared";

import { ApiError, apiFetch, apiSend, messageForCode } from "@/lib/api-client";

export interface ReportExportResult {
  readonly exportId: string;
  readonly reportCode: string;
  readonly attachToken: string | null;
  readonly claimToken: string | null;
}

export interface ReportExportRequest {
  readonly reportCode: string;
  readonly claimToken: string | null;
  readonly locale: ReportArchiveLocale;
  readonly status: "draft" | "complete";
  readonly theme: "default" | "brand";
  readonly snapshot: string;
  readonly pdf: { readonly name: string; readonly blob: Blob };
  readonly docx: { readonly name: string; readonly blob: Blob };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readString(source: Record<string, unknown>, key: string): string | null {
  const value = source[key];
  return typeof value === "string" ? value : null;
}

export async function postReportExport(
  request: ReportExportRequest,
): Promise<ReportExportResult> {
  const body = new FormData();
  body.append("reportCode", request.reportCode);
  if (request.claimToken !== null) {
    body.append("claimToken", request.claimToken);
  }
  body.append("locale", request.locale);
  body.append("status", request.status);
  body.append("theme", request.theme);
  body.append("snapshot", request.snapshot);
  body.append("pdf", request.pdf.blob, request.pdf.name);
  body.append("docx", request.docx.blob, request.docx.name);

  const response = await apiFetch("/reports/exports", { method: "POST", body });
  const payload: unknown = await response.json().catch(() => null);
  const exportId = isRecord(payload) ? readString(payload, "exportId") : null;
  const reportCode = isRecord(payload) ? readString(payload, "reportCode") : null;
  if (exportId === null || reportCode === null) {
    throw new ApiError({
      status: response.status,
      code: "internal_error",
      message: messageForCode("internal_error"),
    });
  }
  return {
    exportId,
    reportCode,
    attachToken: isRecord(payload) ? readString(payload, "attachToken") : null,
    claimToken: isRecord(payload) ? readString(payload, "claimToken") : null,
  };
}

export async function postReportAttach(input: {
  exportId: string;
  attachToken: string;
}): Promise<void> {
  await apiSend(`/reports/exports/${encodeURIComponent(input.exportId)}/attach`, "POST", {
    attachToken: input.attachToken,
  });
}

export async function postReportClaim(input: {
  reportCode: string;
  claimToken: string;
}): Promise<void> {
  await apiSend("/reports/claim", "POST", input);
}
