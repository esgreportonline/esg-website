import type { Post } from "../types";

export function categoryText(
  post: Pick<Post, "category" | "categoryLabel">,
  t: (text: string) => string,
): string {
  return post.categoryLabel ?? t(post.category);
}
