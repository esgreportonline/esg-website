import { Inject, Injectable } from "@nestjs/common";
import {
  EMPTY_PRESS,
  collectPressTexts,
  flattenIssues,
  postImageId,
  postImagePath,
  pressInputSchema,
  pressVideoFileIds,
  type PressInput,
  type PressItem,
} from "@esg/shared/node";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import type { AdminIdentity } from "../admin/admin.types.js";
import { AuditService } from "../audit/audit.service.js";
import { AppError } from "../common/app-error.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import { files, pressItems, type Locale } from "../database/schema/index.js";
import { FilesService } from "../files/files.service.js";
import { TranslationMemoryService } from "../translation/translation-memory.service.js";
import { PRESS_KEY } from "./press.constants.js";

export interface AdminPress {
  config: PressInput;
  updatedAt: string | null;
}

@Injectable()
export class PressService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(TranslationMemoryService) private readonly memory: TranslationMemoryService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  async read(locale: Locale): Promise<PressInput> {
    const { config } = await this.current();
    if (locale === "vi" || config.items.length === 0) {
      return config;
    }
    const map = await this.memory.lookup(locale, collectPressTexts(config));
    return {
      items: config.items.map((item) => ({
        ...item,
        title: map.get(item.title) ?? item.title,
        description: map.get(item.description) ?? item.description,
      })),
    };
  }

  async current(): Promise<AdminPress> {
    const rows = await this.db.select().from(pressItems).orderBy(asc(pressItems.position));
    if (rows.length === 0) {
      return { config: EMPTY_PRESS, updatedAt: null };
    }
    const items: PressItem[] = rows.map((row) =>
      row.kind === "article"
        ? {
            id: row.code,
            kind: "article",
            title: row.title,
            source: row.source,
            description: row.description,
            url: row.articleUrl ?? "",
          }
        : {
            id: row.code,
            kind: "video",
            title: row.title,
            source: row.source,
            description: row.description,
            videoUrl: row.videoFileId === null ? "" : postImagePath(row.videoFileId),
            videoLink: row.videoLink ?? "",
          },
    );
    const latest = rows.map((row) => row.updatedAt).reduce((a, b) => (a.getTime() >= b.getTime() ? a : b));
    return { config: { items }, updatedAt: latest.toISOString() };
  }

  async save(raw: unknown, actor: AdminIdentity, ip: string): Promise<AdminPress> {
    const parsed = pressInputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(
        400,
        "invalid_press",
        "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra các mục được đánh dấu.",
        { fields: flattenIssues(parsed.error) },
      );
    }
    const config = parsed.data;
    const nextIds = [...new Set(pressVideoFileIds(config))];
    await this.assertVideosExist(nextIds);
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${PRESS_KEY}))`);
      const previous = await tx.select({ fileId: pressItems.videoFileId }).from(pressItems);
      const nextSet = new Set(nextIds);
      const removed = [
        ...new Set(previous.map((row) => row.fileId).filter((id): id is string => id !== null)),
      ].filter((id) => !nextSet.has(id));
      await tx.delete(pressItems);
      for (const [index, item] of config.items.entries()) {
        await tx.insert(pressItems).values(
          item.kind === "article"
            ? {
                code: item.id,
                kind: "article" as const,
                title: item.title,
                source: item.source,
                description: item.description,
                articleUrl: item.url,
                position: index,
              }
            : {
                code: item.id,
                kind: "video" as const,
                title: item.title,
                source: item.source,
                description: item.description,
                videoFileId: item.videoUrl === "" ? null : postImageId(item.videoUrl),
                videoLink: item.videoLink === "" ? null : item.videoLink,
                position: index,
              },
        );
      }
      await this.files.markReferenced(tx, nextIds);
      await this.files.markDeleted(tx, removed);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: actor.adminId,
          action: "press.update",
          entity: "press",
          entityId: PRESS_KEY,
          meta: {
            items: config.items.length,
            videos: config.items.filter((item) => item.kind === "video").length,
          },
          ip,
        },
        tx,
      );
    });
    return this.current();
  }

  private async assertVideosExist(ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    const rows = await this.db
      .select({ id: files.id })
      .from(files)
      .where(and(inArray(files.id, ids), eq(files.kind, "press_video"), isNull(files.deletedAt)));
    if (rows.length !== ids.length) {
      throw new AppError(400, "invalid_press", "Có video không còn tồn tại. Vui lòng tải video lên lại.");
    }
  }
}
