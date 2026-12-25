import { and, eq, sql } from "drizzle-orm";

import type { Database } from "../database/client.js";
import { postCategories, type PostSectionCode } from "../database/schema/index.js";
import { uniqueCategoryCode } from "./category-code.js";

type Executor = Pick<Database, "select" | "insert">;

export async function ensurePostCategory(
  tx: Executor,
  section: PostSectionCode,
  name: string,
): Promise<string> {
  const [found] = await tx
    .select({ id: postCategories.id })
    .from(postCategories)
    .where(and(eq(postCategories.section, section), eq(postCategories.name, name)))
    .limit(1);
  if (found !== undefined) {
    return found.id;
  }
  const codes = await tx.select({ code: postCategories.code }).from(postCategories);
  const [last] = await tx
    .select({ position: postCategories.position })
    .from(postCategories)
    .where(eq(postCategories.section, section))
    .orderBy(sql`${postCategories.position} desc`)
    .limit(1);
  const [row] = await tx
    .insert(postCategories)
    .values({
      section,
      name,
      code: uniqueCategoryCode(name, new Set(codes.map((item) => item.code))),
      position: last === undefined ? 0 : last.position + 1,
    })
    .returning({ id: postCategories.id });
  if (row === undefined) {
    throw new Error("Không tạo được chuyên mục");
  }
  return row.id;
}

