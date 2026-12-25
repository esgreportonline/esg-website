import { z } from "zod";

import { postImageId } from "./post-image";
import { parseVideoLink } from "./video-link";

export const PRESS_KINDS = ["video", "article"] as const;

export type PressKind = (typeof PRESS_KINDS)[number];

export const PRESS_MAX_ITEMS = 60;

const idSchema = z
  .string()
  .trim()
  .min(1, "Thiếu mã")
  .max(40, "Mã quá dài")
  .regex(/^[a-z0-9-]+$/, "Mã chỉ gồm chữ thường, số và dấu gạch ngang");

function buildSchemas(limited: boolean) {
  const cap = <T extends z.ZodString>(schema: T, max: number, message: string) =>
    limited ? schema.max(max, message) : schema;

  const common = {
    id: idSchema,
    title: cap(z.string().trim().min(1, "Vui lòng nhập tiêu đề"), 160, "Tiêu đề tối đa 160 ký tự"),
    source: cap(z.string().trim(), 80, "Nguồn tối đa 80 ký tự"),
    description: cap(z.string().trim(), 400, "Mô tả tối đa 400 ký tự"),
  };

  const video = z
    .object({
      ...common,
      kind: z.literal("video"),
      videoUrl: z
        .string()
        .trim()
        .max(300)
        .refine((value) => value === "" || postImageId(value) !== null, "Video tải lên không hợp lệ"),
      videoLink: z.string().trim().max(500),
    })
    .superRefine((value, context) => {
      const hasFile = value.videoUrl !== "";
      const hasLink = value.videoLink !== "";
      if (hasFile === hasLink) {
        context.addIssue({
          code: "custom",
          path: [hasFile ? "videoLink" : "videoUrl"],
          message: hasFile ? "Chỉ chọn tải video lên hoặc dán link, không dùng cả hai" : "Vui lòng tải video lên hoặc dán link video",
        });
        return;
      }
      if (hasLink && parseVideoLink(value.videoLink) === null) {
        context.addIssue({
          code: "custom",
          path: ["videoLink"],
          message: "Link chưa đúng. Hỗ trợ link video YouTube, Vimeo hoặc Facebook",
        });
      }
    });

  const article = z.object({
    ...common,
    kind: z.literal("article"),
    url: z
      .string()
      .trim()
      .min(1, "Vui lòng dán link bài gốc")
      .max(500, "Link tối đa 500 ký tự")
      .regex(/^https:\/\/[^\s"'<>\\]+$/, "Link bài gốc phải bắt đầu bằng https://"),
  });

  const item = z.discriminatedUnion("kind", [video, article]);

  const input = z
    .object({ items: z.array(item) })
    .superRefine((value, context) => {
      if (limited && value.items.length > PRESS_MAX_ITEMS) {
        context.addIssue({ code: "custom", path: ["items"], message: `Tối đa ${PRESS_MAX_ITEMS} mục` });
      }
      const ids = new Set<string>();
      value.items.forEach((entry, index) => {
        if (ids.has(entry.id)) {
          context.addIssue({ code: "custom", path: ["items", index, "id"], message: "Mã mục bị trùng" });
        }
        ids.add(entry.id);
      });
    });

  return { item, input };
}

const limitedSchemas = buildSchemas(true);
const displaySchemas = buildSchemas(false);

export const pressItemSchema = limitedSchemas.item;
export const pressInputSchema = limitedSchemas.input;
export const pressDisplaySchema = displaySchemas.input;

export type PressItem = z.infer<typeof pressItemSchema>;
export type PressVideo = Extract<PressItem, { kind: "video" }>;
export type PressArticle = Extract<PressItem, { kind: "article" }>;
export type PressInput = z.infer<typeof pressInputSchema>;

export const EMPTY_PRESS: PressInput = { items: [] };

export function collectPressTexts(config: PressInput): string[] {
  return config.items
    .flatMap((item) => [item.title, item.description])
    .filter((text) => text.trim() !== "");
}

export function pressVideoFileIds(config: PressInput): string[] {
  const ids: string[] = [];
  for (const item of config.items) {
    if (item.kind === "video" && item.videoUrl !== "") {
      const id = postImageId(item.videoUrl);
      if (id !== null) {
        ids.push(id);
      }
    }
  }
  return ids;
}
