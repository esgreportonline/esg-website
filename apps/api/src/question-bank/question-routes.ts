import { eq, inArray } from "drizzle-orm";

import type { Database } from "../database/client.js";
import {
  questionRouteTags,
  questions,
  type QuestionRouteKind,
} from "../database/schema/index.js";

type Reader = Pick<Database, "select">;
type Writer = Pick<Database, "select" | "insert" | "delete">;

export type RouteValue = Record<string, unknown>;

interface Tag {
  kind: QuestionRouteKind;
  code: string;
  position: number;
}

const KEYS: Readonly<Record<QuestionRouteKind, string>> = {
  sector: "sector_any",
  capability: "capability_any",
};

export function routeToTags(route: RouteValue): Tag[] {
  const tags: Tag[] = [];
  for (const kind of ["sector", "capability"] as const) {
    const value = route[KEYS[kind]];
    if (!Array.isArray(value)) {
      continue;
    }
    const seen = new Set<string>();
    for (const item of value) {
      const code = String(item).trim();
      if (code !== "" && !seen.has(code)) {
        seen.add(code);
        tags.push({ kind, code, position: seen.size });
      }
    }
  }
  return tags;
}

export function tagsToRoute(tags: readonly Pick<Tag, "kind" | "code" | "position">[]): RouteValue {
  if (tags.length === 0) {
    return {};
  }
  const ordered = [...tags].sort((a, b) => a.position - b.position);
  return {
    sector_any: ordered.filter((tag) => tag.kind === "sector").map((tag) => tag.code),
    capability_any: ordered.filter((tag) => tag.kind === "capability").map((tag) => tag.code),
  };
}

export async function loadBankRoutes(db: Reader, bankId: string): Promise<Map<string, RouteValue>> {
  const rows = await db
    .select({
      questionId: questionRouteTags.questionId,
      kind: questionRouteTags.kind,
      code: questionRouteTags.code,
      position: questionRouteTags.position,
    })
    .from(questionRouteTags)
    .innerJoin(questions, eq(questions.id, questionRouteTags.questionId))
    .where(eq(questions.bankId, bankId));
  const grouped = new Map<string, Tag[]>();
  for (const row of rows) {
    const list = grouped.get(row.questionId) ?? [];
    list.push(row);
    grouped.set(row.questionId, list);
  }
  return new Map([...grouped].map(([id, tags]) => [id, tagsToRoute(tags)]));
}

export async function writeRoutes(
  db: Writer,
  entries: readonly { questionId: string; route: RouteValue }[],
): Promise<void> {
  if (entries.length === 0) {
    return;
  }
  await db
    .delete(questionRouteTags)
    .where(inArray(questionRouteTags.questionId, entries.map((entry) => entry.questionId)));
  const values = entries.flatMap((entry) =>
    routeToTags(entry.route).map((tag) => ({ questionId: entry.questionId, ...tag })),
  );
  for (let index = 0; index < values.length; index += 1000) {
    await db.insert(questionRouteTags).values(values.slice(index, index + 1000));
  }
}
