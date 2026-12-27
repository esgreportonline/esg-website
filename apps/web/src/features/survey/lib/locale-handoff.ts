import type { EvidenceItem, EvidenceReviewState } from "@/features/evidence";

const HANDOFF_MAX_AGE_MS = 60 * 1000;

export interface LocaleHandoff {
  readonly evidence: Readonly<Record<string, readonly EvidenceItem[]>>;
  readonly logo: File | null;
  readonly reviews: ReadonlyArray<readonly [File, EvidenceReviewState]>;
}

let stored: { handoff: LocaleHandoff; at: number } | null = null;

export function stashLocaleHandoff(handoff: LocaleHandoff): void {
  stored = { handoff, at: Date.now() };
}

export function peekLocaleHandoff(): LocaleHandoff | null {
  if (stored === null || Date.now() - stored.at > HANDOFF_MAX_AGE_MS) {
    return null;
  }
  return stored.handoff;
}

export function clearLocaleHandoff(): void {
  stored = null;
}
