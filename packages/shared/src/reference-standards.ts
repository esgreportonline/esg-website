import { z } from "zod";

import { isPostImageUrl, postImageId } from "./post-image";

export const REFERENCE_GROUP_CODES = ["E", "S", "G"] as const;
export type ReferenceGroupCode = (typeof REFERENCE_GROUP_CODES)[number];

export const REFERENCE_MAX_STANDARDS = 40;
export const REFERENCE_MAX_STRIP = 12;
export const REFERENCE_MAX_GENERAL = 6;
export const REFERENCE_MAX_GROUP = 15;
export const REFERENCE_MAX_LINKS = 6;

const HTTPS_URL = /^https:\/\/[^\s"'<>\\]+$/;

const idSchema = z
  .string()
  .trim()
  .min(1, "Thiếu mã chuẩn")
  .max(40, "Mã chuẩn quá dài")
  .regex(/^[a-z0-9-]+$/, "Mã chuẩn chỉ gồm chữ thường, số và dấu gạch ngang");

export const referenceLinkSchema = z.object({
  label: z.string().trim().min(1, "Vui lòng nhập tên liên kết").max(80, "Tên liên kết tối đa 80 ký tự"),
  url: z.string().trim().regex(HTTPS_URL, "Liên kết phải bắt đầu bằng https://").max(300, "Liên kết tối đa 300 ký tự"),
});

export const referenceStandardSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1, "Vui lòng nhập tên chuẩn").max(60, "Tên chuẩn tối đa 60 ký tự"),
  subtitle: z.string().trim().max(100, "Tên đầy đủ tối đa 100 ký tự"),
  description: z.string().trim().max(100, "Mô tả ngắn tối đa 100 ký tự"),
  logoUrl: z
    .string()
    .trim()
    .max(300)
    .refine((value) => value === "" || isPostImageUrl(value), "Logo không hợp lệ"),
  overview: z.string().trim().max(2000, "Tổng quan tối đa 2000 ký tự"),
  scope: z.string().trim().max(2000, "Phạm vi áp dụng tối đa 2000 ký tự"),
  benefits: z.string().trim().max(2000, "Lợi ích tối đa 2000 ký tự"),
  links: z.array(referenceLinkSchema).max(REFERENCE_MAX_LINKS, `Tối đa ${REFERENCE_MAX_LINKS} liên kết`),
});

const idList = (max: number) => z.array(idSchema).max(max, `Tối đa ${max} logo`);

export const referenceGroupSchema = z.object({
  ids: idList(REFERENCE_MAX_GROUP),
  extra: z.string().trim().max(160, "Tham chiếu bổ sung tối đa 160 ký tự"),
});

export const referenceStandardsInputSchema = z
  .object({
    standards: z.array(referenceStandardSchema).max(REFERENCE_MAX_STANDARDS, `Tối đa ${REFERENCE_MAX_STANDARDS} chuẩn`),
    general: idList(REFERENCE_MAX_GENERAL),
    strip: idList(REFERENCE_MAX_STRIP),
    groups: z.object({
      E: referenceGroupSchema,
      S: referenceGroupSchema,
      G: referenceGroupSchema,
    }),
  })
  .superRefine((value, context) => {
    const known = new Set<string>();
    value.standards.forEach((standard, index) => {
      if (known.has(standard.id)) {
        context.addIssue({ code: "custom", path: ["standards", index, "id"], message: "Mã chuẩn bị trùng" });
      }
      known.add(standard.id);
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
