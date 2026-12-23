import { RETENTION } from "@esg/shared/node";
import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { GUEST_RETENTION_DAYS } from "../auth/auth.constants.js";
import { FilesService } from "../files/files.service.js";
import { ReportLifecycleService } from "../reports/report-lifecycle.service.js";
import { DRAFT_MAX_AGE_MONTHS } from "../drafts/drafts.constants.js";

import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";

@Injectable()
export class CleanupService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(ReportLifecycleService) private readonly reports: ReportLifecycleService,
  ) {}

  async otpChallenges(): Promise<number> {
    return this.count(sql`
      delete from otp_challenges
      where expires_at < now() - make_interval(days => ${RETENTION.expiredCodeDays})
         or consumed_at < now() - make_interval(days => ${RETENTION.expiredCodeDays})
    `);
  }

  async sessions(): Promise<number> {
    const users = await this.count(sql`delete from user_sessions where expires_at < now()`);
    const admins = await this.count(sql`delete from admin_sessions where expires_at < now()`);
    return users + admins;
  }

  async guests(): Promise<number> {
    return this.count(sql`
      delete from users u
      where u.guest = true
        and u.created_at < now() - make_interval(days => ${GUEST_RETENTION_DAYS})
        and not exists (select 1 from user_sessions s where s.user_id = u.id and s.expires_at > now())
    `);
  }

  async rateLimits(): Promise<number> {
    const counters = await this.count(sql`
      delete from rate_limits
      where window_start < now() - make_interval(days => ${RETENTION.rateLimitDays})
    `);
    const budgets = await this.count(sql`
      delete from usage_budgets
      where window_start < now() - make_interval(days => ${RETENTION.rateLimitDays})
    `);
    return counters + budgets;
  }

  async sentEmails(): Promise<number> {
    return this.count(sql`
      delete from email_outbox
      where status = 'sent' and sent_at < now() - make_interval(days => ${RETENTION.sentEmailDays})
    `);
  }

  async staleDrafts(): Promise<number> {
    return this.count(sql`
      delete from report_drafts
      where updated_at < now() - make_interval(months => ${DRAFT_MAX_AGE_MONTHS})
    `);
  }

  unattachedExports(): Promise<number> {
    return this.reports.removeUnattachedExports();
  }

  abandonedReports(): Promise<number> {
    return this.reports.removeAbandonedReports();
  }

  emptyCompanies(): Promise<number> {
    return this.reports.removeEmptyCompanies();
  }

  orphanFiles(): Promise<number> {
    return this.files.softDeleteUnreferenced();
  }

  purgedFiles(): Promise<number> {
    return this.files.purgeDeleted();
  }

  private async count(query: ReturnType<typeof sql>): Promise<number> {
    const result = await this.db.execute(query);
    return result.rowCount ?? 0;
  }
}
