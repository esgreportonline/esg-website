import { Module } from "@nestjs/common";

import { FeedbackInviteService } from "../feedback/feedback-invite.service.js";
import { ExamService } from "../learning/exam.service.js";
import { PracticeService } from "../learning/practice.service.js";
import { LearningModule } from "../learning/learning.module.js";
import { FeedbackModule } from "../feedback/feedback.module.js";
import { ReportsModule } from "../reports/reports.module.js";
import { MailModule } from "../mail/mail.module.js";
import { MailService } from "../mail/mail.service.js";
import { PostImagesService } from "../posts/post-images.service.js";
import { PostsModule } from "../posts/posts.module.js";
import {
  TRANSLATION_JOB_BUDGET_MS,
  TRANSLATION_PRUNE_GRACE_HOURS,
} from "../translation/translation.constants.js";
import { TranslationService } from "../translation/translation.service.js";
import { CleanupService } from "./cleanup.service.js";
import { JOB_DEFINITIONS, JobScheduler, type JobDefinition } from "./job-scheduler.js";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function buildJobDefinitions(
  cleanup: CleanupService,
  mail: MailService,
  invites: FeedbackInviteService,
  images: PostImagesService,
  translation: TranslationService,
  exams: ExamService,
  practice: PracticeService,
): JobDefinition[] {
  return [
    {
      name: "deliver-outbox",
      intervalMs: 30 * SECOND,
      initialDelayMs: 10 * SECOND,
      track: false,
      run: async () => ({ ...(await mail.deliverDue()) }),
    },
    {
      name: "send-feedback-invites",
      intervalMs: HOUR,
      initialDelayMs: 7 * MINUTE,
      track: true,
      run: async () => ({ ...(await invites.sendDue()) }),
    },
    {
      name: "cleanup-otp-challenges",
      intervalMs: HOUR,
      initialDelayMs: MINUTE,
      track: true,
      run: async () => ({ deleted: await cleanup.otpChallenges() }),
    },
    {
      name: "cleanup-sessions",
      intervalMs: HOUR,
      initialDelayMs: MINUTE,
      track: true,
      run: async () => ({ deleted: await cleanup.sessions() }),
    },
    {
      name: "cleanup-guests",
      intervalMs: DAY,
      initialDelayMs: 3 * MINUTE,
      track: true,
      run: async () => ({ deleted: await cleanup.guests() }),
    },
    {
      name: "cleanup-rate-limits",
      intervalMs: DAY,
      initialDelayMs: 2 * MINUTE,
      track: true,
      run: async () => ({ deleted: await cleanup.rateLimits() }),
    },
    {
      name: "cleanup-sent-emails",
      intervalMs: 7 * DAY,
      initialDelayMs: 3 * MINUTE,
      track: true,
      run: async () => ({ deleted: await cleanup.sentEmails() }),
    },
    {
      name: "cleanup-unattached-exports",
      intervalMs: HOUR,
      initialDelayMs: 4 * MINUTE,
      track: true,
      run: async () => ({
        exports: await cleanup.unattachedExports(),
        reports: await cleanup.abandonedReports(),
        companies: await cleanup.emptyCompanies(),
      }),
    },
    {
      name: "cleanup-orphan-files",
      intervalMs: HOUR,
      initialDelayMs: 5 * MINUTE,
      track: true,
      run: async () => ({
        softDeleted: await cleanup.orphanFiles(),
        purged: await cleanup.purgedFiles(),
      }),
    },
    {
      name: "cleanup-stale-drafts",
      intervalMs: DAY,
      initialDelayMs: 6 * MINUTE,
      track: true,
      run: async () => ({ deleted: await cleanup.staleDrafts() }),
    },
    {
      name: "cleanup-post-images",
      intervalMs: DAY,
      initialDelayMs: 150 * SECOND,
      track: true,
      run: async () => ({ released: await images.releaseUnused() }),
    },
    {
      name: "submit-expired-attempts",
      intervalMs: 2 * MINUTE,
      initialDelayMs: 90 * SECOND,
      track: false,
      run: async () => ({ submitted: await exams.submitExpired() }),
    },
    {
      name: "cleanup-empty-attempts",
      intervalMs: DAY,
      initialDelayMs: 10 * MINUTE,
      track: true,
      run: async () => ({
        deleted: await exams.removeEmptyAttempts(),
        practiceFiles: await practice.removeOrphanFiles(),
      }),
    },
    {
      name: "translate-content",
      intervalMs: 15 * MINUTE,
      initialDelayMs: 8 * MINUTE,
      track: true,
      run: async () => {
        const result = await translation.run({ budgetMs: TRANSLATION_JOB_BUDGET_MS });
        return result === null ? { busy: true } : { ...result };
      },
    },
    {
      name: "prune-translations",
      intervalMs: DAY,
      initialDelayMs: 9 * MINUTE,
      track: true,
      run: async () => {
        const result = await translation.prune(TRANSLATION_PRUNE_GRACE_HOURS);
        return result === null ? { busy: true } : { ...result };
      },
    },
  ];
}

@Module({
  imports: [MailModule, ReportsModule, FeedbackModule, PostsModule, LearningModule],
  providers: [
    CleanupService,
    {
      provide: JOB_DEFINITIONS,
      inject: [
        CleanupService,
        MailService,
        FeedbackInviteService,
        PostImagesService,
        TranslationService,
        ExamService,
        PracticeService,
      ],
      useFactory: buildJobDefinitions,
    },
    JobScheduler,
  ],
  exports: [JobScheduler],
})
export class JobsModule {}
