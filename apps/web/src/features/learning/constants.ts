import { msg } from "@/features/locale";

import type { LearningIndustry } from "./types";

export const CATALOG_PATH = "/chung-chi-esg-ca-nhan";
export const MY_COURSES_PATH = "/chung-chi-esg-ca-nhan/khoa-hoc-cua-toi";
export const assetPath = (code: string, enrollmentId?: string): string =>
  `/chung-chi-esg-ca-nhan/hoc/${encodeURIComponent(code)}${
    enrollmentId === undefined ? "" : `?c=${encodeURIComponent(enrollmentId)}`
  }`;

export const LEVEL_INFO: Readonly<Record<number, { name: string; summary: string }>> = {
  1: {
    name: "Foundation",
    summary: msg("Nắm khái niệm ESG và cách dùng ESG Report Online để lập báo cáo."),
  },
  2: {
    name: "Practitioner",
    summary: msg("Thu thập dữ liệu, đối chiếu minh chứng và lập báo cáo ESG thực tế."),
  },
  3: {
    name: "ESG Lead",
    summary: msg("Điều phối chương trình ESG, đặt mục tiêu và theo dõi kế hoạch hành động."),
  },
  4: {
    name: "Industry Specialist",
    summary: msg("Áp dụng ESG theo đặc thù ngành: sản xuất, giáo dục, thực phẩm, lưu trú."),
  },
  5: {
    name: "Expert & Educator",
    summary: msg("Thẩm định, phản biện và đào tạo người khác về ESG."),
  },
};

export const INDUSTRY_LABELS: Readonly<Record<Exclude<LearningIndustry, "general">, string>> = {
  manufacturing: msg("Sản xuất"),
  education: msg("Giáo dục"),
  food: msg("Thực phẩm"),
  hospitality: msg("Lưu trú"),
};

export const PROGRESS_FLUSH_MS = 10_000;
export const SEGMENT_GAP_SECONDS = 1.5;

export const practicePath = (enrollmentId: string): string =>
  `/chung-chi-esg-ca-nhan/thuc-hanh/${encodeURIComponent(enrollmentId)}`;
export const CERTIFICATES_PATH = "/chung-chi-esg-ca-nhan/chung-nhan";
export const examPath = (id: string): string => `/chung-chi-esg-ca-nhan/thi/${encodeURIComponent(id)}`;
export const verifyPath = (id: string): string => `/verify/${encodeURIComponent(id)}`;

export const DOMAIN_LABELS: Readonly<Record<string, string>> = {
  environment: msg("Môi trường"),
  social: msg("Xã hội"),
  governance: msg("Quản trị"),
  data_evidence: msg("Dữ liệu và minh chứng"),
  reporting_action: msg("Báo cáo và hành động"),
};
