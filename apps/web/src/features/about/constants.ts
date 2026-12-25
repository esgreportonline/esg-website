import type { PostSection } from "@esg/shared";

import type { CategoryOption } from "./types";

import { msg } from "@/features/locale";

export const ABOUT_PATH = "/ve-esg-report-online";

export const SECTION_LABELS: Record<PostSection, string> = {
  "thanh-tuu": msg("Thành tựu"),
  "tin-tuc": msg("Tin tức"),
};

export const ACHIEVEMENT_CATEGORIES = [
  msg("Sự kiện"),
  msg("Dấu mốc"),
  msg("Giải thưởng & ghi nhận"),
] as const;

export const NEWS_CATEGORIES = [
  msg("Giới thiệu ESG Report Online"),
  msg("Kiến thức ESG"),
  msg("Môi trường"),
  msg("Xã hội"),
  msg("Quản trị"),
  msg("Thị trường & chính sách"),
] as const;

export const DEFAULT_CATEGORY_CODES: Readonly<Record<string, string>> = {
  "Sự kiện": "su-kien",
  "Dấu mốc": "dau-moc",
  "Giải thưởng & ghi nhận": "giai-thuong-ghi-nhan",
  "Giới thiệu ESG Report Online": "gioi-thieu-esg-report-online",
  "Kiến thức ESG": "kien-thuc-esg",
  "Môi trường": "moi-truong",
  "Xã hội": "xa-hoi",
  "Quản trị": "quan-tri",
  "Thị trường & chính sách": "thi-truong-chinh-sach",
};

function toOptions(names: readonly string[]): CategoryOption[] {
  return names.map((name) => ({ code: DEFAULT_CATEGORY_CODES[name] ?? name, name, label: null }));
}

export const DEFAULT_CATEGORY_OPTIONS: Record<PostSection, CategoryOption[]> = {
  "thanh-tuu": toOptions(ACHIEVEMENT_CATEGORIES),
  "tin-tuc": toOptions(NEWS_CATEGORIES),
};

export const ACHIEVEMENTS_PAGE_SIZE = 6;
export const NEWS_PAGE_SIZE = 8;

export function isPostSection(value: string): value is PostSection {
  return value === "thanh-tuu" || value === "tin-tuc";
}

export const PRESS_PATH = `${ABOUT_PATH}/bao-chi`;

export function sectionPath(section: PostSection): string {
  return section === "tin-tuc" ? `${ABOUT_PATH}/tin-tuc` : ABOUT_PATH;
}

export function postPath(section: PostSection, slug: string): string {
  return `${ABOUT_PATH}/${section}/${slug}`;
}
