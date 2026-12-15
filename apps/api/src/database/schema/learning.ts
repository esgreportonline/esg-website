import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth.js";
import { createdAt, oneOf, timestamptz, updatedAt, uuidPk } from "./columns.js";
import {
  LEARNING_APPROVALS,
  LEARNING_ASSET_KINDS,
  LEARNING_CLUSTERS,
  LEARNING_DOMAINS,
  LEARNING_FORMATS,
  LEARNING_INDUSTRIES,
  LEARNING_RELEASE_STATUSES,
  type LearningApproval,
  type LearningAssetKind,
  type LearningCluster,
  type LearningDomain,
  type LearningFormat,
  type LearningIndustry,
  type LearningReleaseStatus,
} from "./enums.js";
import { files } from "./files.js";

export interface LearningMatrixRow {
  total: number;
  esg: number;
  platform: number;
  minutes: number;
  note: string;
}

export interface LearningConfig {
  gateVersion: string;
  overallPassRate: number;
  platformPassRate: number;
  platformScoreShare: number;
  mandatoryVideos: string[];
  videoCoverageRatio: number;
  videoMaxSpeed: number;
  readActiveSeconds: number;
  retryCooldownHours: number;
  openLevels: number[];
  matrix: Record<string, LearningMatrixRow>;
}

export const learningReleases = pgTable(
  "learning_releases",
  {
    id: uuidPk(),
    version: text().notNull().unique("learning_releases_version_key"),
    status: text().$type<LearningReleaseStatus>().notNull().default("draft"),
    config: jsonb().$type<LearningConfig>().notNull(),
    contentVersion: text(),
    note: text(),
    publishedAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("learning_releases_status_check", oneOf(t.status, LEARNING_RELEASE_STATUSES)),
    uniqueIndex("learning_releases_single_published_idx")
      .on(t.status)
      .where(sql`${t.status} = 'published'`),
  ],
);

export const learningAssets = pgTable(
  "learning_assets",
  {
    id: uuidPk(),
    releaseId: uuid()
      .notNull()
      .references(() => learningReleases.id, { onDelete: "cascade" }),
    code: text().notNull(),
    kind: text().$type<LearningAssetKind>().notNull(),
    title: text().notNull(),
    description: text().notNull().default(""),
    durationSeconds: integer().notNull().default(0),
    mandatoryPlatform: boolean().notNull().default(false),
    approval: text().$type<LearningApproval>().notNull().default("pending"),
    fileId: uuid().references(() => files.id, { onDelete: "set null" }),
    assetVersion: integer().notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [
    check("learning_assets_kind_check", oneOf(t.kind, LEARNING_ASSET_KINDS)),
    check("learning_assets_approval_check", oneOf(t.approval, LEARNING_APPROVALS)),
    check("learning_assets_duration_check", sql`${t.durationSeconds} >= 0`),
    uniqueIndex("learning_assets_release_code_key").on(t.releaseId, t.code),
    index("learning_assets_file_id_idx").on(t.fileId),
  ],
);

export const learningQuestions = pgTable(
  "learning_questions",
  {
    id: uuidPk(),
    releaseId: uuid()
      .notNull()
      .references(() => learningReleases.id, { onDelete: "cascade" }),
    code: text().notNull(),
    level: integer().notNull(),
    industry: text().$type<LearningIndustry>().notNull().default("general"),
    cluster: text().$type<LearningCluster>().notNull(),
    domain: text().$type<LearningDomain>(),
    format: text().$type<LearningFormat>().notNull().default("text"),
    topic: text().notNull().default(""),
    prompt: text().notNull(),
    options: jsonb().$type<string[]>().notNull(),
    answerKey: jsonb().$type<number[]>().notNull(),
    explanation: text().notNull().default(""),
    assetCode: text(),
    requiredStudy: boolean().notNull().default(false),
    requiredAssetCode: text(),
    minSeconds: integer().notNull().default(0),
    points: integer().notNull().default(1),
    source: text().notNull().default(""),
    approval: text().$type<LearningApproval>().notNull().default("pending"),
    reviewer: text(),
    reviewedOn: text(),
    note: text(),
    position: integer().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("learning_questions_level_check", sql`${t.level} between 1 and 5`),
    check("learning_questions_industry_check", oneOf(t.industry, LEARNING_INDUSTRIES)),
    check("learning_questions_cluster_check", oneOf(t.cluster, LEARNING_CLUSTERS)),
    check("learning_questions_format_check", oneOf(t.format, LEARNING_FORMATS)),
    check("learning_questions_domain_check", sql`${t.domain} is null or ${oneOf(t.domain, LEARNING_DOMAINS)}`),
    check("learning_questions_approval_check", oneOf(t.approval, LEARNING_APPROVALS)),
    check("learning_questions_points_check", sql`${t.points} > 0`),
    uniqueIndex("learning_questions_release_code_key").on(t.releaseId, t.code),
    index("learning_questions_release_level_idx").on(t.releaseId, t.level),
  ],
);

export const learningEnrollments = pgTable(
  "learning_enrollments",
  {
    id: uuidPk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    level: integer().notNull(),
    industry: text().$type<LearningIndustry>().notNull().default("general"),
    displayName: text().notNull(),
    nameConfirmedAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("learning_enrollments_level_check", sql`${t.level} between 1 and 5`),
    check("learning_enrollments_industry_check", oneOf(t.industry, LEARNING_INDUSTRIES)),
    uniqueIndex("learning_enrollments_user_level_industry_key").on(t.userId, t.level, t.industry),
  ],
);

export const learningAssetProgress = pgTable(
  "learning_asset_progress",
  {
    id: uuidPk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    assetCode: text().notNull(),
    assetVersion: integer().notNull(),
    intervals: jsonb().$type<number[][]>().notNull().default([]),
    coverageSeconds: doublePrecision().notNull().default(0),
    activeSeconds: doublePrecision().notNull().default(0),
    sessionStartedAt: timestamptz(),
    lastEventAt: timestamptz(),
    completedAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("learning_asset_progress_user_asset_key").on(t.userId, t.assetCode, t.assetVersion),
  ],
);
