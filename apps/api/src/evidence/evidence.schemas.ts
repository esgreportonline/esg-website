import { REPORT_CODE_PATTERN } from "@esg/shared/node";
import { z } from "zod";

import { EVIDENCE_SCREEN_MAX_COUNT } from "./evidence.constants.js";
import { QUESTION_CODE_PATTERN } from "../question-bank/question-bank.constants.js";

export const uploadEvidenceFieldsSchema = z.object({
  reportCode: z.string().regex(REPORT_CODE_PATTERN),
  questionCode: z.string().regex(QUESTION_CODE_PATTERN),
});

export const listEvidenceQuerySchema = z.object({
  reportCode: z.string().regex(REPORT_CODE_PATTERN),
});

export const evidenceIdSchema = z.uuid();

export const startReviewsSchema = z.object({
  reportCode: z.string().regex(REPORT_CODE_PATTERN),
});

export const screenStartSchema = z.object({
  count: z.number().int().min(1).max(EVIDENCE_SCREEN_MAX_COUNT),
});

export const screenFinishSchema = z.object({
  ticket: z.string().min(10).max(200),
});

export const screenFieldsSchema = z.object({
  questionCode: z.string().regex(QUESTION_CODE_PATTERN),
  ticket: z.string().min(10).max(200),
});
