import { z } from "zod";

import { isPostImageUrl, postImageId } from "./post-image";

export const REFERENCE_GROUP_CODES = ["E", "S", "G"] as const;
export type ReferenceGroupCode = (typeof REFERENCE_GROUP_CODES)[number];

export const REFERENCE_MAX_LINKS = 6;

const HTTPS_URL = /^https:\/\/[^\s"'<>\\]+$/;

const idSchema = z
  .string()
  .trim()
  .min(1, "Thiếu mã chuẩn")
  .max(40, "Mã chuẩn quá dài")
  .regex(/^[a-z0-9-]+$/, "Mã chuẩn chỉ gồm chữ thường, số và dấu gạch ngang");

function buildSchemas(limited: boolean) {
  const cap = <T extends z.ZodString>(schema: T, max: number, message: string) =>
    limited ? schema.max(max, message) : schema;

  const link = z.object({
    label: cap(z.string().trim().min(1, "Vui lòng nhập tên liên kết"), 80, "Tên liên kết tối đa 80 ký tự"),
    url: cap(z.string().trim().regex(HTTPS_URL, "Liên kết phải bắt đầu bằng https://"), 300, "Liên kết tối đa 300 ký tự"),
  });

  const standard = z.object({
    id: idSchema,
    name: cap(z.string().trim().min(1, "Vui lòng nhập tên chuẩn"), 60, "Tên chuẩn tối đa 60 ký tự"),
    subtitle: cap(z.string().trim(), 100, "Tên đầy đủ tối đa 100 ký tự"),
    description: cap(z.string().trim(), 100, "Mô tả ngắn tối đa 100 ký tự"),
    logoUrl: z
      .string()
      .trim()
      .max(300)
      .refine((value) => value === "" || isPostImageUrl(value), "Logo không hợp lệ"),
    overview: cap(z.string().trim(), 2000, "Tổng quan tối đa 2000 ký tự"),
    scope: cap(z.string().trim(), 2000, "Phạm vi áp dụng tối đa 2000 ký tự"),
    benefits: cap(z.string().trim(), 2000, "Lợi ích tối đa 2000 ký tự"),
    links: z.array(link).max(REFERENCE_MAX_LINKS, `Tối đa ${REFERENCE_MAX_LINKS} liên kết`),
  });

  const group = z.object({
    ids: z.array(idSchema),
    extra: cap(z.string().trim(), 160, "Tham chiếu bổ sung tối đa 160 ký tự"),
  });

  const input = z
    .object({
      standards: z.array(standard),
      general: z.array(idSchema),
      strip: z.array(idSchema),
      groups: z.object({ E: group, S: group, G: group }),
    })
    .superRefine((value, context) => {
      const known = new Set<string>();
      value.standards.forEach((item, index) => {
        if (known.has(item.id)) {
          context.addIssue({ code: "custom", path: ["standards", index, "id"], message: "Mã chuẩn bị trùng" });
        }
        known.add(item.id);
      });
      const lists: [string, readonly string[]][] = [
        ["general", value.general],
        ["strip", value.strip],
        ["groups.E.ids", value.groups.E.ids],
        ["groups.S.ids", value.groups.S.ids],
        ["groups.G.ids", value.groups.G.ids],
      ];
      for (const [path, ids] of lists) {
        if (new Set(ids).size !== ids.length) {
          context.addIssue({ code: "custom", path: path.split("."), message: "Một chuẩn bị chọn hai lần trong cùng một khu" });
        }
        for (const id of ids) {
          if (!known.has(id)) {
            context.addIssue({ code: "custom", path: path.split("."), message: "Có chuẩn đã bị xóa nhưng vẫn được chọn" });
          }
        }
      }
    });

  return { link, standard, group, input };
}

const limitedSchemas = buildSchemas(true);
const displaySchemas = buildSchemas(false);

export const referenceLinkSchema = limitedSchemas.link;
export const referenceStandardSchema = limitedSchemas.standard;
export const referenceGroupSchema = limitedSchemas.group;
export const referenceStandardsInputSchema = limitedSchemas.input;
export const referenceStandardsDisplaySchema = displaySchemas.input;

export type ReferenceLink = z.infer<typeof referenceLinkSchema>;
export type ReferenceStandard = z.infer<typeof referenceStandardSchema>;
export type ReferenceStandardsInput = z.infer<typeof referenceStandardsInputSchema>;

export const EMPTY_REFERENCE_STANDARDS: ReferenceStandardsInput = {
  standards: [],
  general: [],
  strip: [],
  groups: {
    E: { ids: [], extra: "" },
    S: { ids: [], extra: "" },
    G: { ids: [], extra: "" },
  },
};

export function collectReferenceTexts(config: ReferenceStandardsInput): string[] {
  const texts: string[] = [];
  for (const standard of config.standards) {
    texts.push(standard.subtitle, standard.description, standard.overview, standard.scope, standard.benefits);
    for (const link of standard.links) {
      texts.push(link.label);
    }
  }
  for (const code of REFERENCE_GROUP_CODES) {
    texts.push(config.groups[code].extra);
  }
  return texts.filter((text) => text.trim() !== "");
}

export function referenceLogoIds(config: ReferenceStandardsInput): string[] {
  const ids: string[] = [];
  for (const standard of config.standards) {
    const id = postImageId(standard.logoUrl);
    if (id !== null) {
      ids.push(id);
    }
  }
  return ids;
}
