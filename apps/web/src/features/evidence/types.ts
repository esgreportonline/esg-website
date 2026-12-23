import type { EvidenceReview } from "@esg/shared";

export interface EvidenceItem {
  readonly id: string;
  readonly file: File;
}

export interface EvidenceReviewState {
  readonly serverId: string;
  readonly review: EvidenceReview;
  readonly rechecking: boolean;
}
