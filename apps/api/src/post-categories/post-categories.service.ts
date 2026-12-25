import { Inject, Injectable } from "@nestjs/common";
import {
  POST_SECTIONS,
  flattenIssues,
  postCategoriesInputSchema,
  type PostCategoriesBySection,
  type PostCategoryView,
  type PostSection,
} from "@esg/shared/node";
import { asc, eq, inArray, sql } from "drizzle-orm";

import type { AdminIdentity } from "../admin/admin.types.js";
import { AuditService } from "../audit/audit.service.js";
import { AppError } from "../common/app-error.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import { postCategories, posts, type Locale } from "../database/schema/index.js";
import { TranslationMemoryService } from "../translation/translation-memory.service.js";
import { uniqueCategoryCode } from "./category-code.js";

const LOCK_KEY = "post-categories";
const TEMP_OFFSET = 1000;

export interface PublicCategory {
  code: string;
  name: string;
  label: string | null;
}

export type PublicCategories = Record<PostSection, PublicCategory[]>;

function emptyBySection<T>(): Record<PostSection, T[]> {
  return { "thanh-tuu": [], "tin-tuc": [] };
}

@Injectable()
export class PostCategoriesService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(TranslationMemoryService) private readonly memory: TranslationMemoryService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async readPublic(locale: Locale): Promise<PublicCategories> {
    const rows = await this.db
      .select()
      .from(postCategories)
      .orderBy(asc(postCategories.section), asc(postCategories.position));
    const map = await this.memory.lookup(
      locale,
      rows.map((row) => row.name),
    );
    const result = emptyBySection<PublicCategory>();
    for (const row of rows) {
      result[row.section].push({ code: row.code, name: row.name, label: map.get(row.name) ?? null });
    }
    return result;
  }

  async current(): Promise<PostCategoriesBySection> {
    const rows = await this.db
      .select({
        id: postCategories.id,
        code: postCategories.code,
        section: postCategories.section,
        name: postCategories.name,
        postCount: sql<number>`(select count(*) from posts as counted where counted.category_id = post_categories.id)::int`,
      })
      .from(postCategories)
      .orderBy(asc(postCategories.section), asc(postCategories.position));
    const result = emptyBySection<PostCategoryView>();
    for (const row of rows) {
      result[row.section].push({
        id: row.id,
        code: row.code,
        name: row.name,
        label: null,
        postCount: row.postCount,
      });
    }
    return result;
  }

  async save(raw: unknown, actor: AdminIdentity, ip: string): Promise<PostCategoriesBySection> {
    const parsed = postCategoriesInputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(
        400,
        "invalid_post_categories",
        "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra các mục được đánh dấu.",
        { fields: flattenIssues(parsed.error) },
      );
    }
    const input = parsed.data;
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${LOCK_KEY}))`);
      const existing = await tx.select().from(postCategories);
      const byId = new Map(existing.map((row) => [row.id, row]));
      const counts = await tx
        .select({ id: posts.categoryId, total: sql<number>`count(*)::int` })
        .from(posts)
        .groupBy(posts.categoryId);
      const used = new Map(counts.map((row) => [row.id, row.total]));

      const kept = new Set<string>();
      for (const section of POST_SECTIONS) {
        for (const [index, entry] of input.sections[section].entries()) {
          if (entry.id === undefined) {
            continue;
          }
          const row = byId.get(entry.id);
          if (row === undefined || row.section !== section) {
            throw new AppError(409, "post_categories_stale", "Danh sách chuyên mục đã thay đổi. Vui lòng tải lại trang.", {
              fields: { [`sections.${section}.${index}.name`]: "Chuyên mục không còn tồn tại." },
            });
          }
          kept.add(entry.id);
        }
      }

      const removed = existing.filter((row) => !kept.has(row.id));
      for (const row of removed) {
        const count = used.get(row.id) ?? 0;
        if (count === 0) {
          continue;
        }
        const target = input.moves[row.id];
        const targetRow = target === undefined ? undefined : byId.get(target);
        if (target === undefined || targetRow === undefined || !kept.has(target) || targetRow.section !== row.section) {
          const message = `Chuyên mục "${row.name}" đang có ${count} bài. Hãy chọn chuyên mục để chuyển các bài sang trước khi xóa.`;
          throw new AppError(409, "post_category_in_use", message, { fields: { [row.id]: message } });
        }
        await tx.update(posts).set({ categoryId: target }).where(eq(posts.categoryId, row.id));
      }
      if (removed.length > 0) {
        await tx.delete(postCategories).where(inArray(postCategories.id, removed.map((row) => row.id)));
      }

      const retained = [...kept];
      if (retained.length > 0) {
        await tx
          .update(postCategories)
          .set({
            name: sql`${postCategories.id}::text`,
            position: sql`${postCategories.position} + ${TEMP_OFFSET}`,
          })
          .where(inArray(postCategories.id, retained));
      }

      const taken = new Set(existing.filter((row) => kept.has(row.id)).map((row) => row.code));
      for (const section of POST_SECTIONS) {
        for (const [index, entry] of input.sections[section].entries()) {
          if (entry.id !== undefined) {
            await tx
              .update(postCategories)
              .set({ name: entry.name, position: index, updatedAt: new Date() })
              .where(eq(postCategories.id, entry.id));
            continue;
          }
          const code = uniqueCategoryCode(entry.name, taken);
          taken.add(code);
          await tx.insert(postCategories).values({ code, section, name: entry.name, position: index });
        }
      }

      await this.audit.record(
        {
          actorType: "admin",
          actorId: actor.adminId,
          action: "post_categories.update",
          entity: "post_categories",
          entityId: LOCK_KEY,
          meta: {
            removed: removed.length,
            moved: Object.keys(input.moves).length,
            total: POST_SECTIONS.reduce((sum, section) => sum + input.sections[section].length, 0),
          },
          ip,
        },
        tx,
      );
    });
    return this.current();
  }
}
