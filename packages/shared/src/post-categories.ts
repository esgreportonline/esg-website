import { z } from "zod";

import { POST_SECTIONS } from "./about";

export const POST_CATEGORY_MAX_PER_SECTION = 30;

const categoryEntrySchema = z.object({
  id: z.uuid("Mã chuyên mục không hợp lệ").optional(),
  name: z.string().trim().min(1, "Vui lòng nhập tên chuyên mục").max(60, "Tên chuyên mục tối đa 60 ký tự"),
});

const sectionListSchema = z
  .array(categoryEntrySchema)
  .min(1, "Mỗi mục cần ít nhất một chuyên mục")
  .max(POST_CATEGORY_MAX_PER_SECTION, `Tối đa ${POST_CATEGORY_MAX_PER_SECTION} chuyên mục mỗi mục`);

export const postCategoriesInputSchema = z
  .object({
    sections: z.object({
      "thanh-tuu": sectionListSchema,
      "tin-tuc": sectionListSchema,
    }),
    moves: z.record(z.uuid(), z.uuid()).default({}),
  })
  .superRefine((value, context) => {
    for (const section of POST_SECTIONS) {
      const seen = new Set<string>();
      value.sections[section].forEach((entry, index) => {
        const key = entry.name.toLocaleLowerCase("vi");
        if (seen.has(key)) {
          context.addIssue({
            code: "custom",
            path: ["sections", section, index, "name"],
            message: "Tên chuyên mục bị trùng",
          });
        }
        seen.add(key);
      });
    }
  });

export type PostCategoriesInput = z.infer<typeof postCategoriesInputSchema>;

export interface PostCategoryView {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly label: string | null;
  readonly postCount: number;
}

export type PostCategoriesBySection = Record<(typeof POST_SECTIONS)[number], PostCategoryView[]>;
