"use client";

import { createContext, useContext } from "react";

import type { EvidenceReviewState } from "../types";

export interface EvidenceReviewsValue {
  readonly get: (file: File) => EvidenceReviewState | null;
  readonly recheck: (file: File) => void;
  readonly setIncluded: (file: File, included: boolean) => void;
}

const EMPTY: EvidenceReviewsValue = {
  get: () => null,
  recheck: () => undefined,
  setIncluded: () => undefined,
};

const EvidenceReviewsContext = createContext<EvidenceReviewsValue>(EMPTY);

export const EvidenceReviewsProvider = EvidenceReviewsContext.Provider;

export function useEvidenceReviews(): EvidenceReviewsValue {
  return useContext(EvidenceReviewsContext);
}
