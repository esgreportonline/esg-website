import { DRAFT_VERSION, draftSnapshotSchema } from "@esg/shared";
import type { DraftSnapshot } from "@esg/shared";

import { ApiError, apiJson, apiSend } from "@/lib/api-client";

export interface ServerDraft {
  readonly snapshot: DraftSnapshot;
  readonly updatedAt: string;
}

export class DraftConflictError extends Error {
  readonly updatedAt: string | null;

  constructor(updatedAt: string | null) {
    super("draft_conflict");
    this.name = "DraftConflictError";
    this.updatedAt = updatedAt;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function query(reportCode: string | null): string {
  return reportCode === null ? "" : `?reportCode=${encodeURIComponent(reportCode)}`;
}

export async function fetchServerDraft(reportCode: string | null): Promise<ServerDraft | null> {
  const payload = await apiJson(`/drafts${query(reportCode)}`, { cache: "no-store" });
  const draft = isRecord(payload) ? payload["draft"] : null;
  if (!isRecord(draft)) {
    return null;
  }
  const parsed = draftSnapshotSchema.safeParse(draft["data"]);
  const updatedAt = draft["updatedAt"];
  if (!parsed.success || typeof updatedAt !== "string") {
    return null;
  }
  return { snapshot: parsed.data, updatedAt };
}

export async function putServerDraft(input: {
  reportCode: string | null;
  snapshot: DraftSnapshot;
  baseUpdatedAt: string | null;
  overwrite: boolean;
}): Promise<string> {
  try {
    const payload = await apiSend("/drafts", "PUT", {
      reportCode: input.reportCode,
      schemaVersion: DRAFT_VERSION,
      data: input.snapshot,
      ...(input.baseUpdatedAt === null ? {} : { baseUpdatedAt: input.baseUpdatedAt }),
      ...(input.overwrite ? { overwrite: true } : {}),
    });
    const updatedAt = isRecord(payload) ? payload["updatedAt"] : null;
    if (typeof updatedAt !== "string") {
      throw new ApiError({ status: 500, code: "internal_error", message: "" });
    }
    return updatedAt;
  } catch (error) {
    if (error instanceof ApiError && error.code === "draft_conflict") {
      throw new DraftConflictError(error.updatedAt);
    }
    throw error;
  }
}

export async function deleteServerDraft(reportCode: string | null): Promise<void> {
  await apiSend(`/drafts${query(reportCode)}`, "DELETE");
}
