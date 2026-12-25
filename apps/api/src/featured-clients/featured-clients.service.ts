import { Inject, Injectable } from "@nestjs/common";
import {
  EMPTY_FEATURED_CLIENTS,
  featuredClientLogoIds,
  featuredClientsInputSchema,
  flattenIssues,
  postImageId,
  postImagePath,
  type FeaturedClientsInput,
} from "@esg/shared/node";
import { and, asc, inArray, isNull, sql } from "drizzle-orm";

import type { AdminIdentity } from "../admin/admin.types.js";
import { AuditService } from "../audit/audit.service.js";
import { AppError } from "../common/app-error.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  featuredClientLogos,
  featuredClientSettings,
  featuredClientTabs,
  files,
  type Locale,
} from "../database/schema/index.js";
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
      displayMode: config.displayMode,
      tabs: config.tabs.map((tab) => ({ ...tab, name: map.get(tab.name) ?? tab.name })),
    };
  }

  async current(): Promise<AdminFeaturedClients> {
    const [tabs, logos, [settings]] = await Promise.all([
      this.db.select().from(featuredClientTabs).orderBy(asc(featuredClientTabs.position)),
      this.db.select().from(featuredClientLogos).orderBy(asc(featuredClientLogos.position)),
      this.db.select().from(featuredClientSettings).limit(1),
    ]);
    const displayMode = settings?.displayMode ?? "tabs";
    if (tabs.length === 0) {
      return {
        config: { ...EMPTY_FEATURED_CLIENTS, displayMode },
        updatedAt: settings?.updatedAt.toISOString() ?? null,
      };
    }
    const byTab = new Map<string, { id: string; name: string; logoUrl: string }[]>();
    for (const logo of logos) {
      const list = byTab.get(logo.tabId) ?? [];
      list.push({ id: logo.code, name: logo.name, logoUrl: postImagePath(logo.fileId) });
      byTab.set(logo.tabId, list);
    }
    const stamps = [
      ...tabs.map((tab) => tab.updatedAt),
      ...logos.map((logo) => logo.createdAt),
      ...(settings === undefined ? [] : [settings.updatedAt]),
    ];
    const latest = stamps.reduce((a, b) => (a.getTime() >= b.getTime() ? a : b));
    return {
      config: {
        displayMode,
        tabs: tabs.map((tab) => ({ id: tab.code, name: tab.name, logos: byTab.get(tab.id) ?? [] })),
      },
      updatedAt: latest.toISOString(),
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
    const nextIds = [...new Set(featuredClientLogoIds(config))];
    await this.assertLogosExist(nextIds);
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${FEATURED_CLIENTS_KEY}))`);
      const previous = await tx.select({ fileId: featuredClientLogos.fileId }).from(featuredClientLogos);
      const nextSet = new Set(nextIds);
      const removed = [...new Set(previous.map((row) => row.fileId))].filter((id) => !nextSet.has(id));
      await tx
        .insert(featuredClientSettings)
        .values({ singleton: true, displayMode: config.displayMode })
        .onConflictDoUpdate({
          target: featuredClientSettings.singleton,
          set: { displayMode: config.displayMode, updatedAt: new Date() },
        });
      await tx.delete(featuredClientTabs);
      for (const [tabIndex, tab] of config.tabs.entries()) {
        const [row] = await tx
          .insert(featuredClientTabs)
          .values({ code: tab.id, name: tab.name, position: tabIndex })
          .returning({ id: featuredClientTabs.id });
        if (row === undefined) {
          continue;
        }
        if (tab.logos.length > 0) {
          await tx.insert(featuredClientLogos).values(
            tab.logos.map((logo, logoIndex) => ({
              code: logo.id,
              tabId: row.id,
              fileId: postImageId(logo.logoUrl) ?? "",
              name: logo.name,
              position: logoIndex,
            })),
          );
        }
      }
      await this.files.markReferenced(tx, nextIds);
      await this.files.markDeleted(tx, removed);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: actor.adminId,
          action: "featured_clients.update",
          entity: "featured_clients",
          entityId: FEATURED_CLIENTS_KEY,
          meta: {
            displayMode: config.displayMode,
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

  private async assertLogosExist(ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    const rows = await this.db
      .select({ id: files.id })
      .from(files)
      .where(and(inArray(files.id, ids), isNull(files.deletedAt)));
    if (rows.length !== ids.length) {
      throw new AppError(400, "invalid_featured_clients", "Có logo không còn tồn tại. Vui lòng tải lại ảnh.");
    }
  }
}
