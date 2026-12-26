import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";

import { adminUsers, users } from "./auth.js";
import { createdAt, oneOf, timestamptz, updatedAt, uuidPk } from "./columns.js";
import {
  EVIDENCE_REVIEW_REASONS,
  EVIDENCE_REVIEW_STATUSES,
  type EvidenceOverrideStatus,
  type EvidenceReviewReason,
  type EvidenceReviewStatus,
} from "./enums.js";
import { files } from "./files.js";
import { reports } from "./reports.js";

export const evidenceFiles = pgTable(
  "evidence_files",
  {
    id: uuidPk(),
    reportId: uuid()
      .notNull()
      .references(() => reports.id, { onDelete: "cascade" }),
    questionCode: text().notNull(),
    fileId: uuid()
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    uploadedByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    unique("evidence_files_report_question_file_key").on(t.reportId, t.questionCode, t.fileId),
    index("evidence_files_file_id_idx").on(t.fileId),
  ],
);

export const evidenceReviews = pgTable(
  "evidence_reviews",
  {
    id: uuidPk(),
    evidenceFileId: uuid()
      .notNull()
      .references(() => evidenceFiles.id, { onDelete: "cascade" }),
    status: text().$type<EvidenceReviewStatus>().notNull().default("pending"),
    reason: text().$type<EvidenceReviewReason>(),
    confidence: integer(),
    note: text(),
    model: text(),
    promptVersion: text(),
    attempts: integer().notNull().default(0),
    reviewedAt: timestamptz(),
    overrideStatus: text().$type<EvidenceOverrideStatus>(),
    overrideNote: text(),
    overriddenByAdminId: uuid().references(() => adminUsers.id, { onDelete: "set null" }),
    overriddenAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("evidence_reviews_evidence_file_id_key").on(t.evidenceFileId),
    check("evidence_reviews_status_check", oneOf(t.status, EVIDENCE_REVIEW_STATUSES)),
    check(
      "evidence_reviews_reason_check",
      sql`${t.reason} is null or ${t.reason} in (${sql.raw(EVIDENCE_REVIEW_REASONS.map((value) => `'${value}'`).join(", "))})`,
    ),
    check(
      "evidence_reviews_override_check",
      sql`${t.overrideStatus} is null or ${t.overrideStatus} in ('valid', 'invalid')`,
    ),
    check(
      "evidence_reviews_confidence_check",
      sql`${t.confidence} is null or (${t.confidence} >= 0 and ${t.confidence} <= 100)`,
    ),
    index("evidence_reviews_pending_idx")
      .on(t.updatedAt)
      .where(sql`${t.status} = 'pending'`),
  ],
);
