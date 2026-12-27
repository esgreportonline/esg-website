import { evidenceReviewSchema } from "@esg/shared";
import type { EvidenceReview, EvidenceUncheckedReason } from "@esg/shared";

import { apiFetch, apiJson, apiSend } from "@/lib/api-client";

export interface ServerEvidence {
  readonly id: string;
  readonly questionCode: string;
  readonly review: EvidenceReview;
}

const UNCHECKED: EvidenceReview = { status: "unchecked", reason: "ai_unavailable" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseItem(value: unknown): ServerEvidence | null {
  if (!isRecord(value) || typeof value["id"] !== "string" || typeof value["questionCode"] !== "string") {
    return null;
  }
  const review = evidenceReviewSchema.safeParse(value["review"]);
  return {
    id: value["id"],
    questionCode: value["questionCode"],
    review: review.success ? review.data : UNCHECKED,
  };
}

export async function uploadEvidence(input: {
  reportCode: string;
  questionCode: string;
  file: File;
}): Promise<ServerEvidence> {
  const body = new FormData();
  body.append("reportCode", input.reportCode);
  body.append("questionCode", input.questionCode);
  body.append("file", input.file, input.file.name);
  const response = await apiFetch("/evidence", { method: "POST", body });
  const payload: unknown = await response.json().catch(() => null);
  const item = parseItem(payload);
  if (item === null) {
    throw new Error("evidence_upload_failed");
  }
  return item;
}

export async function recheckEvidence(id: string): Promise<ServerEvidence> {
  const response = await apiFetch(`/evidence/${encodeURIComponent(id)}/recheck`, { method: "POST" });
  const payload: unknown = await response.json().catch(() => null);
  const item = parseItem(payload);
  if (item === null) {
    throw new Error("evidence_recheck_failed");
  }
  return item;
}

export async function deleteEvidence(id: string): Promise<void> {
  await apiSend(`/evidence/${encodeURIComponent(id)}`, "DELETE");
}

export async function listEvidence(reportCode: string): Promise<ServerEvidence[]> {
  const payload = await apiJson(`/evidence?reportCode=${encodeURIComponent(reportCode)}`, {
    cache: "no-store",
  });
  const list = isRecord(payload) && Array.isArray(payload["evidence"]) ? payload["evidence"] : [];
  const result: ServerEvidence[] = [];
  for (const entry of list) {
    const item = parseItem(entry);
    if (item !== null) {
      result.push(item);
    }
  }
  return result;
}

export interface ReviewStart {
  readonly queued: number;
  readonly reserved: boolean;
}

export async function startEvidenceReviews(reportCode: string): Promise<ReviewStart> {
  const payload = await apiSend("/evidence/reviews", "POST", { reportCode });
  if (!isRecord(payload) || typeof payload["queued"] !== "number" || typeof payload["reserved"] !== "boolean") {
    throw new Error("evidence_reviews_failed");
  }
  return { queued: payload["queued"], reserved: payload["reserved"] };
}

export interface ScreenTicket {
  readonly ticket: string | null;
  readonly reason: EvidenceUncheckedReason | null;
}

export async function startScreen(count: number): Promise<ScreenTicket> {
  const payload = await apiSend("/evidence/screen/start", "POST", { count });
  if (!isRecord(payload)) {
    throw new Error("evidence_screen_failed");
  }
  const ticket = typeof payload["ticket"] === "string" ? payload["ticket"] : null;
  if (ticket !== null) {
    return { ticket, reason: null };
  }
  return { ticket: null, reason: payload["reason"] === "ai_unavailable" ? "ai_unavailable" : "ai_quota" };
}

export async function screenEvidence(input: {
  ticket: string;
  questionCode: string;
  file: File;
}): Promise<EvidenceReview> {
  const body = new FormData();
  body.append("ticket", input.ticket);
  body.append("questionCode", input.questionCode);
  body.append("file", input.file, input.file.name);
  const response = await apiFetch("/evidence/screen", { method: "POST", body });
  const payload: unknown = await response.json().catch(() => null);
  const review = evidenceReviewSchema.safeParse(payload);
  if (!review.success) {
    throw new Error("evidence_screen_failed");
  }
  return review.data;
}

export async function finishScreen(ticket: string): Promise<void> {
  await apiSend("/evidence/screen/finish", "POST", { ticket });
}
