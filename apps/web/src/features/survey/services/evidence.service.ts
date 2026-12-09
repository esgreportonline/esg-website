import { apiFetch, apiJson, apiSend } from "@/lib/api-client";

export interface ServerEvidence {
  readonly id: string;
  readonly questionCode: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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
  const id = isRecord(payload) ? payload["id"] : null;
  if (typeof id !== "string") {
    throw new Error("evidence_upload_failed");
  }
  return { id, questionCode: input.questionCode };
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
  for (const item of list) {
    if (isRecord(item) && typeof item["id"] === "string" && typeof item["questionCode"] === "string") {
      result.push({ id: item["id"], questionCode: item["questionCode"] });
    }
  }
  return result;
}
