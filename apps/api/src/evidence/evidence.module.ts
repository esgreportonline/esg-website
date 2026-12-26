import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module.js";
import { APP_ENV } from "../config/config.constants.js";
import type { AppEnv } from "../config/env.schema.js";
import { GEMINI_DEFAULT_BASE_URL } from "../translation/translation.constants.js";
import { AdminEvidenceController } from "./admin-evidence.controller.js";
import { AdminEvidenceService } from "./admin-evidence.service.js";
import { EvidenceController } from "./evidence.controller.js";
import { EvidenceScreenController } from "./evidence-screen.controller.js";
import { EvidenceScreenService } from "./evidence-screen.service.js";
import { ModelChainReviewer } from "./model-chain-reviewer.js";
import { SettingsService } from "../settings/settings.service.js";
import { EvidenceService } from "./evidence.service.js";
import { EvidenceReviewService } from "./evidence-review.service.js";
import {
  EVIDENCE_REVIEWER,
  type EvidenceReviewer,
} from "./evidence-reviewer.js";
import { GeminiEvidenceReviewer } from "./gemini-evidence-reviewer.js";

@Module({
  imports: [AuthModule],
  controllers: [EvidenceController, EvidenceScreenController, AdminEvidenceController],
  providers: [
    {
      provide: EVIDENCE_REVIEWER,
      inject: [APP_ENV, SettingsService],
      useFactory: (
        env: AppEnv,
        settings: SettingsService,
      ): EvidenceReviewer | null => {
        const apiKey = env.GEMINI_API_KEY;
        if (apiKey === undefined) {
          return null;
        }
        return new ModelChainReviewer({
          readSettings: async () => {
            const ai = await settings.evidenceAi();
            return { models: ai.models, spacingMs: ai.spacingMs };
          },
          createReviewer: (model) =>
            new GeminiEvidenceReviewer({
              apiKey,
              model,
              baseUrl: env.GEMINI_API_BASE_URL ?? GEMINI_DEFAULT_BASE_URL,
            }),
        });
      },
    },
    EvidenceReviewService,
    EvidenceScreenService,
    EvidenceService,
    AdminEvidenceService,
  ],
})
export class EvidenceModule {}
