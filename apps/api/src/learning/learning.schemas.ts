import { z } from "zod";

import {
  LEARNING_APPROVALS,
  LEARNING_ASSET_KINDS,
  LEARNING_CLUSTERS,
  LEARNING_DOMAINS,
  LEARNING_FORMATS,
  LEARNING_INDUSTRIES,
  LEARNING_PRACTICE_DECISIONS,
  LEARNING_PRACTICE_STATUSES,
} from "../database/schema/index.js";
import { PRACTICE_MAX_FILES, PRACTICE_MAX_LINKS, PRACTICE_SUMMARY_MAX } from "./learning.constants.js";

export const importReleaseSchema = z.object({
  version: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{1,40}$/)
    .optional(),
  note: z.string().trim().max(500).optional(),
});

export const assetLocaleSchema = z.enum(["en", "fr", "zh"]);
export const assetLocaleBodySchema = z.object({ durationSeconds: z.coerce.number().int().min(0).max(36000).default(0) });

export const assetCodeSchema = z.string().regex(/^(IMG|VID)-[A-Z0-9-]{1,40}$/);

export const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}\p{N} .'’-]*$/u;

export function normalizeName(value: string): string {
  return value.normalize("NFC").replace(/\s+/gu, " ").trim();
}

export const displayNameSchema = z
  .string()
  .transform(normalizeName)
  .pipe(z.string().min(2).max(80).regex(NAME_PATTERN));

export const enrollSchema = z.object({
  level: z.number().int().min(1).max(5),
  industry: z.enum(LEARNING_INDUSTRIES).default("general"),
  displayName: displayNameSchema,
});

const segmentSchema = z.object({
  start: z.number().min(0).max(36000),
  end: z.number().min(0).max(36000),
  rate: z.number().min(0).max(16),
});

export const progressSchema = z
  .object({
    assetCode: assetCodeSchema,
    segments: z.array(segmentSchema).max(20).optional(),
    activeSeconds: z.number().min(0).max(120).optional(),
  })
  .refine((value) => value.segments !== undefined || value.activeSeconds !== undefined);

export const startAttemptSchema = z.object({
  enrollmentId: z.string().uuid(),
  displayName: displayNameSchema,
});

export const saveAnswersSchema = z.object({
  answers: z
    .array(
      z.object({
        code: z.string().regex(/^[A-Za-z0-9._-]{1,40}$/),
        selected: z.array(z.number().int().min(0).max(9)).max(10),
      }),
    )
    .min(1)
    .max(60),
});

export const submitSchema = z.object({
  answers: saveAnswersSchema.shape.answers.optional(),
});

export const credentialIdSchema = z.string().regex(/^ERO-L[1-5]-\d{4}-\d{6}$/);

export const revokeSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

export const credentialListSchema = z.object({
  q: z.string().trim().max(80).optional(),
  status: z.enum(["issued", "revoked"]).optional(),
});

export const submitPracticeSchema = z.object({
  enrollmentId: z.uuid(),
  summary: z.string().max(PRACTICE_SUMMARY_MAX),
  links: z.array(z.string().max(500)).max(PRACTICE_MAX_LINKS).default([]),
  fileIds: z.array(z.uuid()).max(PRACTICE_MAX_FILES).default([]),
  locale: z.enum(["vi", "en", "fr", "zh"]).default("vi"),
});

export const reviewPracticeSchema = z.object({
  scores: z
    .array(
      z.object({
        code: z.string().min(1).max(40),
        score: z.number().int().min(0).max(4),
        comment: z.string().max(500).optional(),
      }),
    )
    .min(1)
    .max(12),
  comment: z.string().max(2000).default(""),
  decision: z.enum(LEARNING_PRACTICE_DECISIONS),
});

export const practiceQueueSchema = z.object({
  status: z.enum(LEARNING_PRACTICE_STATUSES).optional(),
  q: z.string().trim().max(80).optional(),
});

const questionFieldsSchema = z.object({
  prompt: z.string().trim().min(1).max(2000),
  options: z.array(z.string().trim().min(1).max(600)).length(4),
  answerKey: z.array(z.number().int().min(0).max(3)).min(1).max(4),
  format: z.enum(LEARNING_FORMATS),
  cluster: z.enum(LEARNING_CLUSTERS),
  industry: z.enum(LEARNING_INDUSTRIES),
  domain: z.enum(LEARNING_DOMAINS).nullable(),
  topic: z.string().trim().max(200),
  explanation: z.string().trim().max(3000),
  assetCode: assetCodeSchema.nullable(),
  requiredStudy: z.boolean(),
  requiredAssetCode: assetCodeSchema.nullable(),
  minSeconds: z.number().int().min(0).max(3600),
  points: z.number().int().min(1).max(10),
  source: z.string().trim().max(500),
  approval: z.enum(LEARNING_APPROVALS),
  note: z.string().trim().max(1000).nullable(),
});

export const updateQuestionSchema = questionFieldsSchema
  .omit({ cluster: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "Không có gì để lưu." });

export const createQuestionSchema = questionFieldsSchema
  .partial()
  .required({ prompt: true, options: true, answerKey: true, cluster: true })
  .extend({
    code: z.string().regex(/^L[1-5]-[A-Z]+-\d{3}$/),
    level: z.number().int().min(1).max(5),
  });

export const questionCodeSchema = z.string().regex(/^L[1-5]-[A-Z]+-\d{3}$/);

export const questionListSchema = z.object({
  level: z.coerce.number().int().min(1).max(5).optional(),
  approval: z.enum(LEARNING_APPROVALS).optional(),
  cluster: z.enum(LEARNING_CLUSTERS).optional(),
  industry: z.enum(LEARNING_INDUSTRIES).optional(),
  domain: z.union([z.enum(LEARNING_DOMAINS), z.literal("none")]).optional(),
  q: z.string().trim().max(80).optional(),
});

export const bulkQuestionsSchema = z
  .object({
    codes: z.array(questionCodeSchema).min(1).max(400),
    approval: z.enum(LEARNING_APPROVALS).optional(),
    domain: z.enum(LEARNING_DOMAINS).nullable().optional(),
  })
  .refine((value) => value.approval !== undefined || value.domain !== undefined, {
    message: "Chọn trạng thái hoặc nhóm năng lực để áp dụng.",
  });

export const updateAssetSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(2000),
    durationSeconds: z.number().int().min(0).max(36000),
    approval: z.enum(LEARNING_APPROVALS),
    mandatoryPlatform: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "Không có gì để lưu." });

export const createAssetSchema = z.object({
  code: assetCodeSchema,
  kind: z.enum(LEARNING_ASSET_KINDS),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).default(""),
  durationSeconds: z.number().int().min(0).max(36000).default(0),
  approval: z.enum(LEARNING_APPROVALS).default("pending"),
  mandatoryPlatform: z.boolean().default(false),
});

const matrixRowSchema = z.object({
  total: z.number().int().min(1).max(100),
  esg: z.number().int().min(0).max(100),
  platform: z.number().int().min(0).max(100),
  minutes: z.number().int().min(1).max(300),
  note: z.string().trim().max(300).default(""),
});

export const updateConfigSchema = z
  .object({
    openLevels: z.array(z.number().int().min(1).max(5)).min(1).max(5),
    overallPassRate: z.number().min(0.5).max(1),
    platformPassRate: z.number().min(0.5).max(1),
    platformScoreShare: z.number().min(0).max(0.5),
    retryCooldownHours: z.number().int().min(0).max(720),
    readActiveSeconds: z.number().int().min(0).max(600),
    videoCoverageRatio: z.number().min(0.5).max(1),
    videoMaxSpeed: z.number().min(1).max(2),
    matrix: z.record(z.string().regex(/^[1-5]$/), matrixRowSchema),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "Không có gì để lưu." });

export const practiceCodeSchema = z.string().regex(/^P[0-9][A-Z0-9-]{0,20}$/);

export const practiceTaskSchema = z.object({
  level: z.number().int().min(2).max(5),
  industry: z.enum(LEARNING_INDUSTRIES),
  title: z.string().trim().min(1).max(200),
  deliverables: z.string().trim().max(3000),
  format: z.string().trim().max(300),
  condition: z.string().trim().max(1000),
  criteria: z
    .array(
      z.object({
        code: z.string().regex(/^P[0-9][A-Z0-9-]*-C[0-9]+$/),
        title: z.string().trim().min(1).max(200),
        weight: z.number().gt(0).max(100),
        required: z.boolean(),
        description: z.string().trim().max(1000),
      }),
    )
    .min(1)
    .max(12),
});

export const cloneReleaseSchema = z.object({
  version: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{1,40}$/)
    .optional(),
});
