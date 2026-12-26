import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module.js";
import { APP_ENV } from "../config/config.constants.js";
import type { AppEnv } from "../config/env.schema.js";
import { GEMINI_DEFAULT_BASE_URL } from "../translation/translation.constants.js";
import { AdminEvidenceController } from "./admin-evidence.controller.js";
import { AdminEvidenceService } from "./admin-evidence.service.js";
import { EvidenceController } from "./evidence.controller.js";
import { EvidenceService } from "./evidence.service.js";
import { EvidenceReviewService } from "./evidence-review.service.js";
import {
  EVIDENCE_REVIEWER,
  type EvidenceReviewer,
} from "./evidence-reviewer.js";
import { GeminiEvidenceReviewer } from "./gemini-evidence-reviewer.js";

@Module({
  imports: [AuthModule],
  controllers: [EvidenceController, AdminEvidenceController],
  providers: [
    {
      provide: EVIDENCE_REVIEWER,
      inject: [APP_ENV],
      useFactory: (env: AppEnv): EvidenceReviewer | null =>
        env.GEMINI_API_KEY === undefined
          ? null
          : new GeminiEvidenceReviewer({
              apiKey: env.GEMINI_API_KEY,
              model: env.GEMINI_MODEL,
              baseUrl: env.GEMINI_API_BASE_URL ?? GEMINI_DEFAULT_BASE_URL,
            }),
    },
    EvidenceReviewService,
    EvidenceService,
    AdminEvidenceService,
  ],
})
export class EvidenceModule {}
