import {
  EVIDENCE_REJECT_MIN_CONFIDENCE,
  type EvidenceInvalidReason,
} from "@esg/shared/node";

export const EVIDENCE_REVIEWER = Symbol("EVIDENCE_REVIEWER");

export interface EvidenceReviewRequest {
  questionText: string;
  evidenceHint: string | null;
  mime: string;
  data: Buffer;
  maxWaitMs?: number;
}

export interface EvidenceVerdict {
  verdict: "valid" | "invalid";
  confidence: number;
  reason: EvidenceInvalidReason | null;
  note: string;
  model?: string;
}

export interface EvidenceReviewer {
  readonly model: string;
  review(request: EvidenceReviewRequest): Promise<EvidenceVerdict>;
}

export class EvidenceReviewerError extends Error {
  constructor(
    message: string,
    readonly quota: boolean = false,
  ) {
    super(message);
    this.name = "EvidenceReviewerError";
  }
}

export type EvidenceDecision =
  | { status: "valid"; reason: null }
  | { status: "invalid"; reason: EvidenceInvalidReason };

export function decideEvidence(verdict: EvidenceVerdict): EvidenceDecision {
  if (
    verdict.verdict === "invalid" &&
    verdict.confidence >= EVIDENCE_REJECT_MIN_CONFIDENCE
  ) {
    return { status: "invalid", reason: verdict.reason ?? "unrelated" };
  }
  return { status: "valid", reason: null };
}
