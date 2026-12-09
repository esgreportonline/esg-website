import { RETENTION } from "@esg/shared/node";

export const DRAFT_RATE_LIMIT = { limit: 120, windowSeconds: 60 } as const;
export const MAX_DRAFT_CHARS = 600_000;
export const DRAFT_MAX_AGE_MONTHS = RETENTION.draftMonths;
