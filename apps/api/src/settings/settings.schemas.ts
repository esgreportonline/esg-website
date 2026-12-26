import {
  EVIDENCE_AI_LIMITS,
  FEEDBACK_INVITE_DELAY_LIMITS,
} from "@esg/shared/node";
import { z } from "zod";

export const SETTING_KEYS = {
  feedbackInviteDelayDays: "feedback.invite_delay_days",
  inquiryNotifyEmail: "inquiry.notify_email",
  evidenceAiEnabled: "evidence.ai_enabled",
  evidenceAiDailyLimit: "evidence.ai_daily_limit",
  evidenceAiUserDailyLimit: "evidence.ai_user_daily_limit",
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
  })
  .strict();

export type SettingsPatch = z.infer<typeof settingsPatchSchema>;
