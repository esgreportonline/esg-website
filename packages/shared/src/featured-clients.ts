import { z } from "zod";

import { postImageId } from "./post-image";

const idSchema = z
  .string()
  .trim()
  .min(1, "Thiếu mã")
  .max(40, "Mã quá dài")
  .regex(/^[a-z0-9-]+$/, "Mã chỉ gồm chữ thường, số và dấu gạch ngang");

export const FEATURED_CLIENT_DISPLAY_MODES = ["tabs", "all"] as const;

export type FeaturedClientDisplayMode = (typeof FEATURED_CLIENT_DISPLAY_MODES)[number];

function buildSchemas(limited: boolean) {
  const cap = <T extends z.ZodString>(schema: T, max: number, message: string) =>
    limited ? schema.max(max, message) : schema;

  const logo = z.object({
    id: idSchema,
    name: cap(z.string().trim().min(1, "Vui lòng nhập tên đơn vị"), 80, "Tên đơn vị tối đa 80 ký tự"),
    logoUrl: z
      .string()
      .trim()
      .min(1, "Vui lòng tải logo lên")
      .max(300)
      .refine((value) => postImageId(value) !== null, "Logo không hợp lệ"),
  });

  const tab = z.object({
    id: idSchema,
    name: cap(z.string().trim().min(1, "Vui lòng nhập tên tab"), 60, "Tên tab tối đa 60 ký tự"),
    logos: z.array(logo),
  });

  const input = z
    .object({ displayMode: z.enum(FEATURED_CLIENT_DISPLAY_MODES).default("tabs"), tabs: z.array(tab) })
    .superRefine((value, context) => {
      const tabIds = new Set<string>();
      const logoIds = new Set<string>();
      value.tabs.forEach((item, tabIndex) => {
        if (tabIds.has(item.id)) {
          context.addIssue({ code: "custom", path: ["tabs", tabIndex, "id"], message: "Mã tab bị trùng" });
        }
        tabIds.add(item.id);
        item.logos.forEach((entry, logoIndex) => {
          if (logoIds.has(entry.id)) {
            context.addIssue({
              code: "custom",
              path: ["tabs", tabIndex, "logos", logoIndex, "id"],
              message: "Mã logo bị trùng",
            });
          }
          logoIds.add(entry.id);
        });
      });
    });

  return { logo, tab, input };
}

const limitedSchemas = buildSchemas(true);
const displaySchemas = buildSchemas(false);

export const featuredClientLogoSchema = limitedSchemas.logo;
export const featuredClientTabSchema = limitedSchemas.tab;
export const featuredClientsInputSchema = limitedSchemas.input;
export const featuredClientsDisplaySchema = displaySchemas.input;

export type FeaturedClientLogo = z.infer<typeof featuredClientLogoSchema>;
export type FeaturedClientTab = z.infer<typeof featuredClientTabSchema>;
export type FeaturedClientsInput = z.infer<typeof featuredClientsInputSchema>;

export const EMPTY_FEATURED_CLIENTS: FeaturedClientsInput = { displayMode: "tabs", tabs: [] };

export function collectFeaturedClientTexts(config: FeaturedClientsInput): string[] {
  return config.tabs.map((tab) => tab.name).filter((text) => text.trim() !== "");
}

export function featuredClientLogoIds(config: FeaturedClientsInput): string[] {
  const ids: string[] = [];
  for (const tab of config.tabs) {
    for (const logo of tab.logos) {
      const id = postImageId(logo.logoUrl);
      if (id !== null) {
        ids.push(id);
      }
    }
  }
  return ids;
}
