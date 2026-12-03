import { myReportListSchema, myReportSnapshotResponseSchema } from "@esg/shared";
import type { MyReport, ReportArchiveFormat, ReportSnapshot } from "@esg/shared";

import { ApiError, apiFetch, apiJson, apiSend, networkError } from "@/lib/api-client";
import { downloadBlob } from "@/lib/download-blob";

export class MyReportsError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "MyReportsError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function wrap(error: unknown): MyReportsError {
  if (error instanceof ApiError) {
    return new MyReportsError(error.message, error.status);
  }
  return new MyReportsError(networkError().message, 0);
}

async function guarded<T>(task: () => Promise<T>): Promise<T> {
  try {
    return await task();
  } catch (error) {
    throw wrap(error);
  }
}

export type MyReportsResult =
  | { readonly signedIn: false }
  | { readonly signedIn: true; readonly email: string; readonly reports: MyReport[] };

async function readEmail(): Promise<string | null> {
  const payload = await apiJson("/auth/me", { cache: "no-store" });
  const email = isRecord(payload) ? payload["email"] : null;
  return typeof email === "string" ? email : null;
}

export function fetchMyReports(): Promise<MyReportsResult> {
  return guarded(async () => {
    const email = await readEmail();
    if (email === null) {
      return { signedIn: false } as const;
    }
    let payload: unknown;
    try {
      payload = await apiJson("/my-reports", { cache: "no-store" });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return { signedIn: false } as const;
      }
      throw error;
    }
    const parsed = myReportListSchema.safeParse(payload);
    if (!parsed.success) {
      throw networkError();
    }
    return { signedIn: true, email, reports: parsed.data.reports } as const;
  });
}

export function fetchMyReportSnapshot(
  exportId: string,
): Promise<{ snapshot: ReportSnapshot; reportCode: string }> {
  return guarded(async () => {
    const payload = await apiJson(`/my-reports/${encodeURIComponent(exportId)}/snapshot`, {
      cache: "no-store",
    });
    const parsed = myReportSnapshotResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw networkError();
    }
    return parsed.data;
  });
}

export function deleteMyReport(exportId: string): Promise<void> {
  return guarded(async () => {
    await apiSend(`/my-reports/${encodeURIComponent(exportId)}`, "DELETE");
  });
}

function fileNameFrom(response: Response, fallback: string): string {
  const header = response.headers.get("content-disposition") ?? "";
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded !== undefined) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      return fallback;
    }
  }
  return /filename="([^"]+)"/i.exec(header)?.[1] ?? fallback;
}

export function downloadMyReportFile(
  exportId: string,
  format: ReportArchiveFormat,
): Promise<void> {
  return guarded(async () => {
    const response = await apiFetch(
      `/my-reports/${encodeURIComponent(exportId)}/files/${format}`,
      { cache: "no-store" },
    );
    const blob = await response.blob();
    downloadBlob(blob, fileNameFrom(response, `${exportId}.${format}`));
  });
}

export function signOutMyReports(): Promise<void> {
  return guarded(async () => {
    await apiSend("/auth/logout", "POST");
  });
}
