export const EVIDENCE_UPLOAD_RATE_LIMIT = {
  limit: 60,
  windowSeconds: 600,
} as const;
export const EVIDENCE_READ_RATE_LIMIT = {
  limit: 120,
  windowSeconds: 60,
} as const;
export const MAX_EVIDENCE_PER_QUESTION = 10;
export const EVIDENCE_REVIEW_RECHECK_RATE_LIMIT = {
  limit: 20,
  windowSeconds: 600,
} as const;
export const EVIDENCE_REVIEW_MAX_ATTEMPTS = 5;
export const EVIDENCE_REVIEW_CONCURRENCY = 2;
export const EVIDENCE_REVIEW_STALE_MINUTES = 5;
export const EVIDENCE_REVIEW_PROMPT_VERSION = "v1";
export const EVIDENCE_REVIEW_BUDGET_WINDOW_SECONDS = 86_400;
export const EVIDENCE_REVIEW_RETRY_DELAY_MS = 3000;
export const EVIDENCE_REVIEW_TIMEOUT_MS = 60_000;
export const EVIDENCE_REVIEW_MAX_OUTPUT_TOKENS = 1024;
export const EVIDENCE_REVIEW_MAX_WAIT_MS = 300_000;
export const EVIDENCE_SCREEN_MAX_WAIT_MS = 120_000;
export const EVIDENCE_REVIEW_MODEL_COOLDOWNS_MS = [60_000, 300_000, 1_800_000] as const;
export const EVIDENCE_REPORT_REVIEW_RATE_LIMIT = {
  limit: 20,
  windowSeconds: 600,
} as const;
export const EVIDENCE_SCREEN_RATE_LIMIT = {
  limit: 400,
  windowSeconds: 600,
} as const;
export const EVIDENCE_SCREEN_START_RATE_LIMIT = {
  limit: 20,
  windowSeconds: 600,
} as const;
export const EVIDENCE_SCREEN_TICKET_TTL_MS = 30 * 60_000;
export const EVIDENCE_SCREEN_MAX_COUNT = 500;
