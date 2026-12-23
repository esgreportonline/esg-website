import { z } from "zod";

export const EVIDENCE_REVIEW_STATUSES = ["pending", "valid", "invalid", "unchecked"] as const;

export const EVIDENCE_INVALID_REASONS = [
  "blank_or_unreadable",
  "unrelated",
  "contradicts_answer",
  "looks_fabricated",
] as const;

export const EVIDENCE_UNCHECKED_REASONS = ["ai_unavailable", "ai_quota", "ai_error"] as const;

export const EVIDENCE_REVIEW_REASONS = [
  ...EVIDENCE_INVALID_REASONS,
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

export function isEvidenceAccepted(status: EvidenceReviewStatus): boolean {
  return status === "valid";
}
