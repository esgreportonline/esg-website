import {
  EVIDENCE_AI_LIMITS,
  EVIDENCE_AI_MODEL_PATTERN,
  FEEDBACK_INVITE_DELAY_LIMITS,
} from "@esg/shared/node";
import { z } from "zod";

export const SETTING_KEYS = {
  feedbackInviteDelayDays: "feedback.invite_delay_days",
  inquiryNotifyEmail: "inquiry.notify_email",
  evidenceAiEnabled: "evidence.ai_enabled",
  evidenceAiDailyLimit: "evidence.ai_daily_limit",
  evidenceAiUserDailyLimit: "evidence.ai_user_daily_limit",
  evidenceAiIpDailyLimit: "evidence.ai_ip_daily_limit",
  evidenceAiSpacingMs: "evidence.ai_spacing_ms",
  evidenceAiModels: "evidence.ai_models",
} as const;

export const settingsPatchSchema = z
  .object({
    feedbackInviteDelayDays: z
      .number()
      .int()
      .min(FEEDBACK_INVITE_DELAY_LIMITS.min)
      .max(FEEDBACK_INVITE_DELAY_LIMITS.max)
      .nullable()
      .optional(),
    inquiryNotifyEmail: z
      .string()
      .trim()
      .toLowerCase()
      .max(120)
      .pipe(z.email())
      .nullable()
      .optional(),
    evidenceAiEnabled: z.boolean().nullable().optional(),
    evidenceAiDailyLimit: z
      .number()
      .int()
      .min(0)
      .max(EVIDENCE_AI_LIMITS.daily)
      .nullable()
      .optional(),
    evidenceAiUserDailyLimit: z
      .number()
      .int()
      .min(0)
      .max(EVIDENCE_AI_LIMITS.user)
      .nullable()
      .optional(),
    evidenceAiIpDailyLimit: z
      .number()
      .int()
      .min(0)
      .max(EVIDENCE_AI_LIMITS.ip)
      .nullable()
      .optional(),
    evidenceAiSpacingMs: z
      .number()
      .int()
      .min(EVIDENCE_AI_LIMITS.spacingMs.min)
      .max(EVIDENCE_AI_LIMITS.spacingMs.max)
      .nullable()
      .optional(),
    evidenceAiModels: z
      .array(z.string().trim().toLowerCase().regex(EVIDENCE_AI_MODEL_PATTERN))
      .min(1)
      .max(EVIDENCE_AI_LIMITS.maxModels)
      .refine((models) => new Set(models).size === models.length, {
        message: "Tên model bị trùng.",
      })
      .nullable()
      .optional(),
  })
  .strict();

export type SettingsPatch = z.infer<typeof settingsPatchSchema>;
