import { z } from "zod";

import { LEARNING_INDUSTRIES } from "../database/schema/index.js";

export const importReleaseSchema = z.object({
  version: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{1,40}$/)
    .optional(),
  note: z.string().trim().max(500).optional(),
});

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
