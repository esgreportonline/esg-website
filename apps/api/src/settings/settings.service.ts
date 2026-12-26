import type { AdminSettingsView } from "@esg/shared/node";
import { Inject, Injectable } from "@nestjs/common";
import { inArray, sql } from "drizzle-orm";

import { APP_ENV } from "../config/config.constants.js";
import type { AppEnv } from "../config/env.schema.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import { settings } from "../database/schema/index.js";
import { FEEDBACK_INVITE_DELAY_DAYS } from "../feedback/feedback.constants.js";
import {
  SETTING_KEYS,
  settingsPatchSchema,
  type SettingsPatch,
} from "./settings.schemas.js";

export interface EvidenceAiSettings {
  enabled: boolean;
  dailyLimit: number;
  userDailyLimit: number;
  ipDailyLimit: number;
  spacingMs: number;
  models: string[];
}

type SettingsExecutor = Pick<Database, "insert" | "delete">;

@Injectable()
export class SettingsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  async read(): Promise<AdminSettingsView> {
    const rows = await this.db
      .select({ key: settings.key, value: settings.value })
      .from(settings)
      .where(inArray(settings.key, Object.values(SETTING_KEYS)));
    const stored = new Map(rows.map((row) => [row.key, row.value]));
    const delay = settingsPatchSchema.shape.feedbackInviteDelayDays.safeParse(
      stored.get(SETTING_KEYS.feedbackInviteDelayDays),
    );
    const email = settingsPatchSchema.shape.inquiryNotifyEmail.safeParse(
      stored.get(SETTING_KEYS.inquiryNotifyEmail),
    );
    const ai = this.evidenceAiFrom(stored);
    return {
      feedbackInviteDelayDays: delay.data ?? FEEDBACK_INVITE_DELAY_DAYS,
      inquiryNotifyEmail: email.data ?? null,
      evidenceAiEnabled: ai.enabled,
      evidenceAiDailyLimit: ai.dailyLimit,
      evidenceAiUserDailyLimit: ai.userDailyLimit,
      evidenceAiIpDailyLimit: ai.ipDailyLimit,
      evidenceAiSpacingMs: ai.spacingMs,
      evidenceAiModels: ai.models,
      defaults: {
        feedbackInviteDelayDays: FEEDBACK_INVITE_DELAY_DAYS,
        inquiryNotifyEmail: this.env.ADMIN_NOTIFY_EMAIL ?? null,
        evidenceAiEnabled: this.env.EVIDENCE_AI_ENABLED,
        evidenceAiDailyLimit: this.env.EVIDENCE_AI_DAILY_LIMIT,
        evidenceAiUserDailyLimit: this.env.EVIDENCE_AI_USER_DAILY_LIMIT,
        evidenceAiIpDailyLimit: this.env.EVIDENCE_AI_IP_DAILY_LIMIT,
        evidenceAiSpacingMs: this.env.EVIDENCE_AI_SPACING_MS,
        evidenceAiModels: this.defaultModels(),
      },
    };
  }

  async evidenceAi(): Promise<EvidenceAiSettings> {
    const rows = await this.db
      .select({ key: settings.key, value: settings.value })
      .from(settings)
      .where(
        inArray(settings.key, [
          SETTING_KEYS.evidenceAiEnabled,
          SETTING_KEYS.evidenceAiDailyLimit,
          SETTING_KEYS.evidenceAiUserDailyLimit,
          SETTING_KEYS.evidenceAiIpDailyLimit,
          SETTING_KEYS.evidenceAiSpacingMs,
          SETTING_KEYS.evidenceAiModels,
        ]),
      );
    return this.evidenceAiFrom(
      new Map(rows.map((row) => [row.key, row.value])),
    );
  }

  private evidenceAiFrom(
    stored: ReadonlyMap<string, unknown>,
  ): EvidenceAiSettings {
    const enabled = settingsPatchSchema.shape.evidenceAiEnabled.safeParse(
      stored.get(SETTING_KEYS.evidenceAiEnabled),
    );
    const daily = settingsPatchSchema.shape.evidenceAiDailyLimit.safeParse(
      stored.get(SETTING_KEYS.evidenceAiDailyLimit),
    );
    const perUser =
      settingsPatchSchema.shape.evidenceAiUserDailyLimit.safeParse(
        stored.get(SETTING_KEYS.evidenceAiUserDailyLimit),
      );
    const ip = settingsPatchSchema.shape.evidenceAiIpDailyLimit.safeParse(
      stored.get(SETTING_KEYS.evidenceAiIpDailyLimit),
    );
    const spacing = settingsPatchSchema.shape.evidenceAiSpacingMs.safeParse(
      stored.get(SETTING_KEYS.evidenceAiSpacingMs),
    );
    const models = settingsPatchSchema.shape.evidenceAiModels.safeParse(
      stored.get(SETTING_KEYS.evidenceAiModels),
    );
    return {
      ipDailyLimit: ip.data ?? this.env.EVIDENCE_AI_IP_DAILY_LIMIT,
      spacingMs: spacing.data ?? this.env.EVIDENCE_AI_SPACING_MS,
      models: models.data ?? this.defaultModels(),
      enabled: enabled.data ?? this.env.EVIDENCE_AI_ENABLED,
      dailyLimit: daily.data ?? this.env.EVIDENCE_AI_DAILY_LIMIT,
      userDailyLimit: perUser.data ?? this.env.EVIDENCE_AI_USER_DAILY_LIMIT,
    };
  }

  private defaultModels(): string[] {
    return this.env.EVIDENCE_AI_MODELS?.split(",") ?? [this.env.GEMINI_MODEL];
  }

  async write(
    patch: SettingsPatch,
    executor: SettingsExecutor = this.db,
  ): Promise<void> {
    for (const [field, key] of Object.entries(SETTING_KEYS)) {
      const value = patch[field as keyof SettingsPatch];
      if (value === undefined) {
        continue;
      }
      if (value === null) {
        await executor.delete(settings).where(inArray(settings.key, [key]));
        continue;
      }
      await executor
        .insert(settings)
        .values({ key, value })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value, updatedAt: sql`now()` },
        });
    }
  }
}
