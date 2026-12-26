import { z } from "zod";

export const EVIDENCE_REVIEW_STATUSES = ["pending", "valid", "invalid", "unchecked"] as const;

export const EVIDENCE_INVALID_REASONS = [
  "blank_or_unreadable",
  "unrelated",
  "contradicts_answer",
  "looks_fabricated",
] as const;

export const EVIDENCE_ADMIN_REASONS = ["admin_rejected"] as const;

export const EVIDENCE_UNCHECKED_REASONS = ["ai_unavailable", "ai_quota", "ai_error", "awaiting_report"] as const;

export const EVIDENCE_REVIEW_REASONS = [
  ...EVIDENCE_INVALID_REASONS,
  ...EVIDENCE_ADMIN_REASONS,
  ...EVIDENCE_UNCHECKED_REASONS,
] as const;

export const EVIDENCE_REJECT_MIN_CONFIDENCE = 60;

export type EvidenceReviewStatus = (typeof EVIDENCE_REVIEW_STATUSES)[number];
export type EvidenceInvalidReason = (typeof EVIDENCE_INVALID_REASONS)[number];
export type EvidenceUncheckedReason = (typeof EVIDENCE_UNCHECKED_REASONS)[number];
export type EvidenceReviewReason = (typeof EVIDENCE_REVIEW_REASONS)[number];

export const evidenceReviewSchema = z.object({
  status: z.enum(EVIDENCE_REVIEW_STATUSES),
  reason: z.enum(EVIDENCE_REVIEW_REASONS).nullable(),
});

export type EvidenceReview = z.infer<typeof evidenceReviewSchema>;

export type EvidenceOverrideStatus = Extract<EvidenceReviewStatus, "valid" | "invalid">;

export function effectiveEvidenceReview(row: {
  status: EvidenceReviewStatus | null;
  reason: EvidenceReviewReason | null;
  overrideStatus: EvidenceOverrideStatus | null;
}): EvidenceReview {
  if (row.overrideStatus === "valid") {
    return { status: "valid", reason: null };
  }
  if (row.overrideStatus === "invalid") {
    return { status: "invalid", reason: "admin_rejected" };
  }
  return {
    status: row.status ?? "unchecked",
    reason: row.status === null ? "ai_unavailable" : row.reason,
  };
}

export function isEvidenceAccepted(status: EvidenceReviewStatus): boolean {
  return status === "valid";
}

export const REPORT_EVIDENCE_REVIEWS = ["valid", "invalid", "unchecked"] as const;

export type ReportEvidenceReview = (typeof REPORT_EVIDENCE_REVIEWS)[number];

export function toReportEvidenceReview(status: EvidenceReviewStatus | null): ReportEvidenceReview {
  if (status === "valid" || status === "invalid") {
    return status;
  }
  return "unchecked";
}
