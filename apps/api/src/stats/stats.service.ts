import { Inject, Injectable } from "@nestjs/common";
import { flattenIssues, statsInputSchema, type StatItem } from "@esg/shared/node";
import { asc, sql } from "drizzle-orm";

import type { AdminIdentity } from "../admin/admin.types.js";
import { AuditService } from "../audit/audit.service.js";
import { AppError } from "../common/app-error.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import { achievementStats, type Locale } from "../database/schema/index.js";
import { TranslationMemoryService } from "../translation/translation-memory.service.js";
import { ACHIEVEMENT_STATS_KEY } from "./stats.constants.js";

export interface AdminStats {
  items: StatItem[];
  updatedAt: string | null;
}

@Injectable()
export class StatsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(TranslationMemoryService) private readonly memory: TranslationMemoryService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async read(locale: Locale): Promise<{ items: StatItem[] }> {
    const { items } = await this.current();
    const map = await this.memory.lookup(
      locale,
      items.map((item) => item.label),
    );
    return { items: items.map((item) => ({ ...item, label: map.get(item.label) ?? item.label })) };
  }

  async current(): Promise<AdminStats> {
    const rows = await this.db.select().from(achievementStats).orderBy(asc(achievementStats.position));
    if (rows.length === 0) {
      return { items: [], updatedAt: null };
    }
    const latest = rows.map((row) => row.updatedAt).reduce((a, b) => (a.getTime() >= b.getTime() ? a : b));
    return {
      items: rows.map((row) => ({ value: row.value, label: row.label })),
      updatedAt: latest.toISOString(),
    };
  }

  async save(raw: unknown, actor: AdminIdentity, ip: string): Promise<AdminStats> {
    const parsed = statsInputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(
        400,
        "invalid_stats",
        "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra các mục được đánh dấu.",
        { fields: flattenIssues(parsed.error) },
      );
    }
    const { items } = parsed.data;
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ACHIEVEMENT_STATS_KEY}))`);
      await tx.delete(achievementStats);
      if (items.length > 0) {
        await tx
          .insert(achievementStats)
          .values(items.map((item, index) => ({ value: item.value, label: item.label, position: index })));
      }
      await this.audit.record(
        {
          actorType: "admin",
          actorId: actor.adminId,
          action: "stats.update",
          entity: "achievement_stats",
          entityId: ACHIEVEMENT_STATS_KEY,
          meta: { items: items.length },
          ip,
        },
        tx,
      );
    });
    return this.current();
  }
}
