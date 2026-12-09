import { RETENTION } from "@esg/shared/node";

export const UNATTACHED_EXPORT_MAX_AGE_HOURS = RETENTION.unverifiedExportDays * 24;
export const ABANDONED_REPORT_MAX_AGE_DAYS = RETENTION.unverifiedReportDays;
export const EMPTY_COMPANY_MAX_AGE_DAYS = RETENTION.emptyCompanyDays;

export const EXPORT_RATE_LIMIT = { limit: 20, windowSeconds: 3600 } as const;
export const OWNER_ACTION_RATE_LIMIT = { limit: 60, windowSeconds: 60 } as const;
