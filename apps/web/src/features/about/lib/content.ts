import "server-only";

import {
  EMPTY_RICH_DOC,
  POST_SECTIONS,
  POST_STATUSES,
  sanitizeRichDoc,
  statItemSchema,
} from "@esg/shared";
import { z } from "zod";

import type { Locale } from "@/features/locale";
import { ServerApiError, serverApiJson } from "@/server/api-server";

import type { AchievementStats, Post, PostSection } from "../types";

const REVALIDATE_SECONDS = 60;

const summarySchema = z.object({
  id: z.string().min(1),
  section: z.enum(POST_SECTIONS),
  slug: z.string().min(1),
  category: z.string(),
  title: z.string(),
  summary: z.string(),
  coverUrl: z.string(),
  author: z.string(),
  readMinutes: z.number(),
  publishedAt: z.string(),
  featured: z.boolean(),
  popular: z.boolean(),
  spotlight: z.boolean(),
  status: z.enum(POST_STATUSES),
  likes: z.number().int().min(0),
});

const staleCache = new Map<string, unknown>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function fetchWithStale(path: string): Promise<unknown> {
  try {
    const payload = await serverApiJson(path, REVALIDATE_SECONDS);
    staleCache.set(path, payload);
    return payload;
  } catch (error) {
    if (error instanceof ServerApiError && error.status === 404) {
      throw error;
    }
    if (staleCache.has(path)) {
      console.error(error);
      return staleCache.get(path);
    }
    throw error;
  }
}

function toPost(value: z.infer<typeof summarySchema>, body: Post["body"]): Post {
  return {
    id: value.id,
    slug: value.slug,
    section: value.section,
    category: value.category,
    title: value.title,
    summary: value.summary,
    coverUrl: value.coverUrl === "" ? null : value.coverUrl,
    author: value.author,
    readMinutes: value.readMinutes,
    publishedAt: value.publishedAt,
    likes: value.likes,
    featured: value.featured,
    popular: value.popular,
    spotlight: value.spotlight,
    status: value.status,
    isSample: false,
    body,
  };
}

export async function getPosts(
  section: PostSection,
  locale: Locale = "vi",
): Promise<Post[]> {
  const payload = await fetchWithStale(`/posts?section=${section}&locale=${locale}&limit=200`);
  const raw = isRecord(payload) && Array.isArray(payload["posts"]) ? payload["posts"] : [];
  const posts: Post[] = [];
  for (const item of raw) {
    const parsed = summarySchema.safeParse(item);
    if (parsed.success) {
      posts.push(toPost(parsed.data, EMPTY_RICH_DOC));
    } else {
      console.error("Bỏ qua bài viết lỗi dữ liệu:", parsed.error.issues[0]?.message);
    }
  }
  return posts;
}

export async function getPost(
  section: PostSection,
  slug: string,
  locale: Locale = "vi",
): Promise<Post | null> {
  let payload: unknown;
  try {
    payload = await fetchWithStale(
      `/posts/${section}/${encodeURIComponent(slug)}?locale=${locale}`,
    );
  } catch (error) {
    if (error instanceof ServerApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
  const parsed = summarySchema.safeParse(payload);
  if (!parsed.success || !isRecord(payload)) {
    return null;
  }
  return toPost(parsed.data, sanitizeRichDoc(payload["body"]));
}

export async function getAchievementStats(
  locale: Locale = "vi",
): Promise<AchievementStats | null> {
  const payload = await fetchWithStale(`/stats?locale=${locale}`);
  const items = z
    .array(statItemSchema)
    .safeParse(isRecord(payload) ? payload["items"] : null);
  if (!items.success || items.data.length === 0) {
    return null;
  }
  return {
    isSample: false,
    items: items.data.map((item, index) => ({
      id: `stat-${index}`,
      value: item.value,
      label: item.label,
    })),
  };
}
