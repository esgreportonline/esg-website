import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth.js";
import { createdAt, oneOf, timestamptz, updatedAt, uuidPk } from "./columns.js";
import {
  LEARNING_APPROVALS,
  LEARNING_ATTEMPT_STATUSES,
  LEARNING_ASSET_KINDS,
  LEARNING_CLUSTERS,
  LEARNING_CREDENTIAL_STATUSES,
  LEARNING_DOMAINS,
  LEARNING_FORMATS,
  LEARNING_INDUSTRIES,
  LEARNING_PRACTICE_DECISIONS,
  LEARNING_PRACTICE_STATUSES,
  LEARNING_RELEASE_STATUSES,
  TRANSLATION_LOCALES,
  type TranslationLocale,
  type LearningApproval,
  type LearningAssetKind,
  type LearningAttemptStatus,
  type LearningCluster,
  type LearningCredentialStatus,
  type LearningDomain,
  type LearningFormat,
  type LearningIndustry,
  type LearningPracticeDecision,
  type LearningPracticeStatus,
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

export interface PracticeCriterion {
  code: string;
  title: string;
  weight: number;
  required: boolean;
  description: string;
}

export interface PracticeTask {
  code: string;
  level: number;
  industry: LearningIndustry;
  title: string;
  deliverables: string;
  format: string;
  condition: string;
  criteria: PracticeCriterion[];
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
    config: jsonb().$type<LearningConfig>(),
    gateVersion: text().notNull().default("ERO-ONBOARD-1.0"),
    overallPassRate: doublePrecision().notNull().default(0.8),
    platformPassRate: doublePrecision().notNull().default(0.8),
    platformScoreShare: doublePrecision().notNull().default(0.2),
    videoCoverageRatio: doublePrecision().notNull().default(1),
    videoMaxSpeed: doublePrecision().notNull().default(1),
    readActiveSeconds: integer().notNull().default(45),
    retryCooldownHours: integer().notNull().default(12),
    contentVersion: text(),
    note: text(),
    publishedAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("learning_releases_status_check", oneOf(t.status, LEARNING_RELEASE_STATUSES)),
    check(
      "learning_releases_thresholds_check",
      sql`${t.overallPassRate} between 0 and 1 and ${t.platformPassRate} between 0 and 1 and ${t.platformScoreShare} between 0 and 1 and ${t.videoCoverageRatio} between 0 and 1`,
    ),
    check(
      "learning_releases_limits_check",
      sql`${t.videoMaxSpeed} > 0 and ${t.readActiveSeconds} >= 0 and ${t.retryCooldownHours} >= 0`,
    ),
    uniqueIndex("learning_releases_single_published_idx")
      .on(t.status)
      .where(sql`${t.status} = 'published'`),
  ],
);

export const learningReleaseOpenLevels = pgTable(
  "learning_release_open_levels",
  {
    releaseId: uuid()
      .notNull()
      .references(() => learningReleases.id, { onDelete: "cascade" }),
    level: integer().notNull(),
  },
  (t) => [
    primaryKey({ name: "learning_release_open_levels_pkey", columns: [t.releaseId, t.level] }),
    check("learning_release_open_levels_level_check", sql`${t.level} between 1 and 5`),
  ],
);

export const learningReleaseMandatoryVideos = pgTable(
  "learning_release_mandatory_videos",
  {
    releaseId: uuid()
      .notNull()
      .references(() => learningReleases.id, { onDelete: "cascade" }),
    assetCode: text().notNull(),
    position: integer().notNull(),
  },
  (t) => [
    primaryKey({ name: "learning_release_mandatory_videos_pkey", columns: [t.releaseId, t.assetCode] }),
    uniqueIndex("learning_release_mandatory_videos_position_key").on(t.releaseId, t.position),
  ],
);

export const learningExamMatrix = pgTable(
  "learning_exam_matrix",
  {
    releaseId: uuid()
      .notNull()
      .references(() => learningReleases.id, { onDelete: "cascade" }),
    level: integer().notNull(),
    total: integer().notNull(),
    esg: integer().notNull(),
    platform: integer().notNull(),
    minutes: integer().notNull(),
    note: text().notNull().default(""),
  },
  (t) => [
    primaryKey({ name: "learning_exam_matrix_pkey", columns: [t.releaseId, t.level] }),
    check("learning_exam_matrix_level_check", sql`${t.level} between 1 and 5`),
    check("learning_exam_matrix_total_check", sql`${t.total} = ${t.esg} + ${t.platform}`),
    check("learning_exam_matrix_counts_check", sql`${t.esg} >= 0 and ${t.platform} >= 0 and ${t.minutes} >= 0`),
  ],
);

export const learningPracticeTasks = pgTable(
  "learning_practice_tasks",
  {
    id: uuidPk(),
    releaseId: uuid()
      .notNull()
      .references(() => learningReleases.id, { onDelete: "cascade" }),
    code: text().notNull(),
    level: integer().notNull(),
    industry: text().$type<LearningIndustry>().notNull(),
    title: text().notNull(),
    deliverables: text().notNull().default(""),
    format: text().notNull().default(""),
    condition: text().notNull().default(""),
    position: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("learning_practice_tasks_industry_check", oneOf(t.industry, LEARNING_INDUSTRIES)),
    check("learning_practice_tasks_level_check", sql`${t.level} between 1 and 5`),
    uniqueIndex("learning_practice_tasks_release_code_key").on(t.releaseId, t.code),
    uniqueIndex("learning_practice_tasks_release_scope_key").on(t.releaseId, t.level, t.industry),
  ],
);

export const learningPracticeCriteria = pgTable(
  "learning_practice_criteria",
  {
    id: uuidPk(),
    taskId: uuid()
      .notNull()
      .references(() => learningPracticeTasks.id, { onDelete: "cascade" }),
    code: text().notNull(),
    title: text().notNull(),
    weight: doublePrecision().notNull(),
    required: boolean().notNull().default(false),
    description: text().notNull().default(""),
    position: integer().notNull(),
  },
  (t) => [
    check("learning_practice_criteria_weight_check", sql`${t.weight} >= 0 and ${t.weight} <= 100`),
    uniqueIndex("learning_practice_criteria_task_code_key").on(t.taskId, t.code),
    uniqueIndex("learning_practice_criteria_task_position_key").on(t.taskId, t.position),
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

export const learningAssetFiles = pgTable(
  "learning_asset_files",
  {
    id: uuidPk(),
    assetId: uuid()
      .notNull()
      .references(() => learningAssets.id, { onDelete: "cascade" }),
    locale: text().$type<TranslationLocale>().notNull(),
    fileId: uuid()
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    durationSeconds: integer().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    check("learning_asset_files_locale_check", oneOf(t.locale, TRANSLATION_LOCALES)),
    check("learning_asset_files_duration_check", sql`${t.durationSeconds} >= 0`),
    uniqueIndex("learning_asset_files_asset_locale_key").on(t.assetId, t.locale),
    index("learning_asset_files_file_id_idx").on(t.fileId),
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

export interface ExamItem {
  code: string;
  order: number[];
}

export interface DomainTally {
  earned: number;
  max: number;
}

export interface AttemptItemResult {
  code: string;
  earned: number;
  max: number;
}

export interface AttemptResult {
  scoreEsg: number;
  scorePlatform: number;
  scoreTotal: number;
  passedTheory: boolean;
  grade: string;
  domains: Partial<Record<LearningDomain, DomainTally>>;
  items: AttemptItemResult[];
}

export const learningAttempts = pgTable(
  "learning_attempts",
  {
    id: uuidPk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    enrollmentId: uuid()
      .notNull()
      .references(() => learningEnrollments.id, { onDelete: "cascade" }),
    releaseId: uuid()
      .notNull()
      .references(() => learningReleases.id, { onDelete: "restrict" }),
    level: integer().notNull(),
    industry: text().$type<LearningIndustry>().notNull().default("general"),
    status: text().$type<LearningAttemptStatus>().notNull().default("in_progress"),
    startedAt: timestamptz().notNull().defaultNow(),
    deadlineAt: timestamptz().notNull(),
    submittedAt: timestamptz(),
    exam: jsonb().$type<ExamItem[]>().notNull(),
    answers: jsonb().$type<Record<string, number[]>>().notNull().default({}),
    result: jsonb().$type<AttemptResult>(),
    scoreTotal: doublePrecision(),
    passedTheory: boolean(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("learning_attempts_status_check", oneOf(t.status, LEARNING_ATTEMPT_STATUSES)),
    check("learning_attempts_level_check", sql`${t.level} between 1 and 5`),
    uniqueIndex("learning_attempts_single_open_idx")
      .on(t.userId, t.level, t.industry)
      .where(sql`${t.status} = 'in_progress'`),
    index("learning_attempts_user_idx").on(t.userId, t.level, t.industry, t.startedAt),
    index("learning_attempts_enrollment_idx").on(t.enrollmentId),
    index("learning_attempts_release_idx").on(t.releaseId),
  ],
);

export const learningCredentials = pgTable(
  "learning_credentials",
  {
    id: uuidPk(),
    credentialId: text().notNull().unique("learning_credentials_credential_id_key"),
    userId: uuid().references(() => users.id, { onDelete: "set null" }),
    attemptId: uuid().references(() => learningAttempts.id, { onDelete: "set null" }),
    level: integer().notNull(),
    industry: text().$type<LearningIndustry>().notNull().default("general"),
    recipientName: text().notNull(),
    grade: text().notNull(),
    scoreTotal: doublePrecision().notNull(),
    scoreEsg: doublePrecision().notNull(),
    scorePlatform: doublePrecision().notNull(),
    domains: jsonb().$type<Partial<Record<LearningDomain, DomainTally>>>().notNull().default({}),
    releaseVersion: text().notNull(),
    issuedAt: timestamptz().notNull().defaultNow(),
    status: text().$type<LearningCredentialStatus>().notNull().default("issued"),
    revokedAt: timestamptz(),
    revokedBy: text(),
    revokedReason: text(),
    createdAt: createdAt(),
  },
  (t) => [
    check("learning_credentials_status_check", oneOf(t.status, LEARNING_CREDENTIAL_STATUSES)),
    check("learning_credentials_level_check", sql`${t.level} between 1 and 5`),
    uniqueIndex("learning_credentials_attempt_key").on(t.attemptId),
    uniqueIndex("learning_credentials_single_issued_idx")
      .on(t.userId, t.level, t.industry)
      .where(sql`${t.status} = 'issued'`),
    index("learning_credentials_user_idx").on(t.userId),
  ],
);

export const learningCredentialCounters = pgTable(
  "learning_credential_counters",
  {
    level: integer().notNull(),
    year: integer().notNull(),
    lastNumber: integer().notNull().default(0),
  },
  (t) => [uniqueIndex("learning_credential_counters_key").on(t.level, t.year)],
);

export const learningPracticeSubmissions = pgTable(
  "learning_practice_submissions",
  {
    id: uuidPk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    enrollmentId: uuid()
      .notNull()
      .references(() => learningEnrollments.id, { onDelete: "cascade" }),
    attemptId: uuid()
      .notNull()
      .references(() => learningAttempts.id, { onDelete: "cascade" }),
    releaseId: uuid()
      .notNull()
      .references(() => learningReleases.id, { onDelete: "restrict" }),
    level: integer().notNull(),
    industry: text().$type<LearningIndustry>().notNull().default("general"),
    taskCode: text().notNull(),
    taskTitle: text().notNull(),
    round: integer().notNull().default(1),
    status: text().$type<LearningPracticeStatus>().notNull().default("submitted"),
    summary: text().notNull(),
    links: jsonb().$type<string[]>().notNull().default([]),
    locale: text().notNull().default("vi"),
    submittedAt: timestamptz().notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [
    check("learning_practice_status_check", oneOf(t.status, LEARNING_PRACTICE_STATUSES)),
    uniqueIndex("learning_practice_round_key").on(t.attemptId, t.round),
    uniqueIndex("learning_practice_open_idx")
      .on(t.attemptId)
      .where(sql`${t.status} = 'submitted'`),
    index("learning_practice_queue_idx").on(t.status, t.submittedAt),
    index("learning_practice_user_idx").on(t.userId),
  ],
);

export const learningPracticeFiles = pgTable(
  "learning_practice_files",
  {
    id: uuidPk(),
    submissionId: uuid()
      .notNull()
      .references(() => learningPracticeSubmissions.id, { onDelete: "cascade" }),
    fileId: uuid()
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("learning_practice_files_file_key").on(t.fileId),
    index("learning_practice_files_submission_idx").on(t.submissionId),
  ],
);

export interface PracticeCriterionScore {
  code: string;
  title: string;
  weight: number;
  required: boolean;
  score: number;
  comment: string;
}

export const learningPracticeReviews = pgTable(
  "learning_practice_reviews",
  {
    id: uuidPk(),
    submissionId: uuid()
      .notNull()
      .references(() => learningPracticeSubmissions.id, { onDelete: "cascade" }),
    reviewerId: uuid(),
    reviewerName: text().notNull(),
    scores: jsonb().$type<PracticeCriterionScore[]>().notNull(),
    scorePercent: doublePrecision().notNull(),
    requiredMet: boolean().notNull(),
    decision: text().$type<LearningPracticeDecision>().notNull(),
    comment: text().notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [
    check("learning_practice_decision_check", oneOf(t.decision, LEARNING_PRACTICE_DECISIONS)),
    uniqueIndex("learning_practice_reviews_submission_key").on(t.submissionId),
  ],
);
