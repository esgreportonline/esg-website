import type { EvidenceReview } from "@esg/shared";

export interface EvidenceItem {
  readonly id: string;
  readonly file: File;
}

export interface EvidenceReviewState {
  readonly questionCode: string;
  readonly serverId: string | null;
  readonly review: EvidenceReview;
  readonly rechecking: boolean;
  readonly included: boolean;
}
