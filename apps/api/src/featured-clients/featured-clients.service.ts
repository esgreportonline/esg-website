import { Inject, Injectable } from "@nestjs/common";
import {
  EMPTY_FEATURED_CLIENTS,
  featuredClientLogoIds,
  featuredClientsInputSchema,
  flattenIssues,
  type FeaturedClientsInput,
} from "@esg/shared/node";
import { eq } from "drizzle-orm";

import type { AdminIdentity } from "../admin/admin.types.js";
import { AuditService } from "../audit/audit.service.js";
import { AppError } from "../common/app-error.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import { siteStats, type Locale } from "../database/schema/index.js";
import { FilesService } from "../files/files.service.js";
import { TranslationMemoryService } from "../translation/translation-memory.service.js";
import { FEATURED_CLIENTS_KEY } from "./featured-clients.constants.js";

export interface AdminFeaturedClients {
  config: FeaturedClientsInput;
  updatedAt: string | null;
}

@Injectable()
export class FeaturedClientsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(TranslationMemoryService) private readonly memory: TranslationMemoryService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  async read(locale: Locale): Promise<FeaturedClientsInput> {
    const { config } = await this.current();
    if (locale === "vi" || config.tabs.length === 0) {
      return config;
    }
    const map = await this.memory.lookup(
      locale,
      config.tabs.map((tab) => tab.name).filter((text) => text !== ""),
    );
    return {
      tabs: config.tabs.map((tab) => ({ ...tab, name: map.get(tab.name) ?? tab.name })),
    };
  }

  async current(): Promise<AdminFeaturedClients> {
    const [row] = await this.db
      .select({ value: siteStats.value, updatedAt: siteStats.updatedAt })
      .from(siteStats)
      .where(eq(siteStats.key, FEATURED_CLIENTS_KEY))
      .limit(1);
    if (row === undefined) {
      return { config: EMPTY_FEATURED_CLIENTS, updatedAt: null };
    }
    const parsed = featuredClientsInputSchema.safeParse(row.value);
    return {
      config: parsed.success ? parsed.data : EMPTY_FEATURED_CLIENTS,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async save(raw: unknown, actor: AdminIdentity, ip: string): Promise<AdminFeaturedClients> {
    const parsed = featuredClientsInputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(
        400,
        "invalid_featured_clients",
        "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra các mục được đánh dấu.",
        { fields: flattenIssues(parsed.error) },
      );
    }
    const config = parsed.data;
    const previous = await this.current();
    const nextIds = new Set(featuredClientLogoIds(config));
    const removed = featuredClientLogoIds(previous.config).filter((id) => !nextIds.has(id));
    await this.db.transaction(async (tx) => {
      await tx
        .insert(siteStats)
        .values({ key: FEATURED_CLIENTS_KEY, value: config })
        .onConflictDoUpdate({ target: siteStats.key, set: { value: config, updatedAt: new Date() } });
      await this.files.markReferenced(tx, [...nextIds]);
      await this.files.markDeleted(tx, removed);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: actor.adminId,
          action: "featured_clients.update",
          entity: "featured_clients",
          entityId: FEATURED_CLIENTS_KEY,
          meta: {
            tabs: config.tabs.length,
            logos: config.tabs.reduce((sum, tab) => sum + tab.logos.length, 0),
          },
          ip,
        },
        tx,
      );
    });
    return this.current();
  }
}
