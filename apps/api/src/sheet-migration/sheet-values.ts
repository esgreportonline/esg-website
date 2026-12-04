import {
  HEADCOUNT_TIERS,
  INDUSTRY_SOURCES,
  REPORT_PERIODS,
  REPORT_PERIOD_LABELS,
} from "@esg/shared/node";

import type {
  ContactConsent,
  ExportStatus,
  HeadcountTier,
  InquiryKind,
  InquiryPriority,
  InquiryStatus,
  Locale,
  ReportBrand,
  SectorCode,
} from "../database/schema/index.js";
import { LOCALES } from "../database/schema/index.js";

const VIETNAM_OFFSET = "+07:00";

function key(text: string): string {
  return text.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
}

function lookup<T extends string>(table: Readonly<Record<string, T>>, text: string): T | null {
  return table[key(text)] ?? null;
}

const INDUSTRY_LABELS: Readonly<Record<string, keyof typeof INDUSTRY_SOURCES>> = {
  "sản xuất": "manufacturing",
  "thương mại & bán lẻ": "retail",
  "thương mại và bán lẻ": "retail",
  "dịch vụ": "services",
  "công nghệ thông tin": "it",
  "xây dựng & bất động sản": "construction",
  "xây dựng và bất động sản": "construction",
  "nông nghiệp & thực phẩm": "agriculture",
  "nông nghiệp và thực phẩm": "agriculture",
  "giáo dục & đào tạo": "education",
  "giáo dục và đào tạo": "education",
  khác: "other",
  "hoạt động đặc thù": "other",
};

const HEADCOUNT_LABELS: Readonly<Record<string, HeadcountTier>> = {
  "dưới 10 người": "lt-10",
  "10 – 49 người": "10-49",
  "10 - 49 người": "10-49",
  "50 – 199 người": "50-199",
  "50 - 199 người": "50-199",
  "200 – 499 người": "200-499",
  "200 - 499 người": "200-499",
  "từ 500 người": "gte-500",
};

const INQUIRY_STATUS_LABELS: Readonly<Record<string, InquiryStatus>> = {
  "mới tiếp nhận": "new",
  "đang liên hệ": "contacting",
  "chờ khách phản hồi": "awaiting_customer",
  "đã hẹn tư vấn": "scheduled",
  "đã gửi báo giá": "quoted",
  "đang thực hiện": "in_progress",
  "hoàn tất": "done",
  "không tiếp tục": "declined",
  "trùng / không hợp lệ": "invalid",
};

const PRIORITY_LABELS: Readonly<Record<string, InquiryPriority>> = {
  "bình thường": "normal",
  cao: "high",
  khẩn: "urgent",
};

const INQUIRY_KIND_LABELS: Readonly<Record<string, InquiryKind>> = {
  "tư vấn": "consulting",
  "kiểm định": "verification",
};

const EXPORT_STATUS_LABELS: Readonly<Record<string, ExportStatus>> = {
  "bản nháp": "draft",
  "đầy đủ": "complete",
};

const BRAND_LABELS: Readonly<Record<string, ReportBrand>> = {
  "mặc định": "default",
  "thương hiệu": "brand",
};

const PERIOD_BY_LABEL: Readonly<Record<string, string>> = Object.fromEntries(
  REPORT_PERIODS.map((period) => [key(REPORT_PERIOD_LABELS[period]), period]),
);

export function parseIndustry(text: string): { code: string; sector: SectorCode } | null {
  const code = lookup(INDUSTRY_LABELS, text) ?? (text in INDUSTRY_SOURCES ? (text as keyof typeof INDUSTRY_SOURCES) : null);
  return code === null ? null : { code, sector: INDUSTRY_SOURCES[code] };
}

export function parseHeadcount(text: string): HeadcountTier | null {
  const direct = key(text);
  if (direct in HEADCOUNT_TIERS) {
    return direct as HeadcountTier;
  }
  return lookup(HEADCOUNT_LABELS, text);
}

export function parseReportPeriod(text: string): string | null {
  const direct = key(text);
  if ((REPORT_PERIODS as readonly string[]).includes(direct)) {
    return direct;
  }
  return PERIOD_BY_LABEL[direct] ?? null;
}

export function parseInquiryStatus(text: string): InquiryStatus | null {
  return lookup(INQUIRY_STATUS_LABELS, text);
}

export function parseInquiryPriority(text: string): InquiryPriority | null {
  return lookup(PRIORITY_LABELS, text);
}

export function parseInquiryKind(text: string): InquiryKind | null {
  return lookup(INQUIRY_KIND_LABELS, text);
}

export function parseExportStatus(text: string): ExportStatus | null {
  return lookup(EXPORT_STATUS_LABELS, text);
}

export function parseBrand(text: string): ReportBrand | null {
  return lookup(BRAND_LABELS, text);
}

export function parseLocale(text: string): Locale | null {
  const value = key(text);
  return (LOCALES as readonly string[]).includes(value) ? (value as Locale) : null;
}

export function parseConsent(text: string): boolean {
  return key(text) === "đồng ý" || key(text) === "có";
}

export function parseContactConsent(text: string): ContactConsent {
  const value = key(text);
  if (value === "có") {
    return "yes";
  }
  if (value === "không") {
    return "no";
  }
  return "unconfirmed";
}

const LOCAL_TIME = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const ISO_LOCAL = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/;
const ISO_DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(value: string | undefined, width = 2): string {
  return (value ?? "0").padStart(width, "0");
}

export function parseSheetTime(text: string): Date | null {
  const value = text.trim();
  if (value === "") {
    return null;
  }
  const local = LOCAL_TIME.exec(value);
  if (local !== null) {
    const stamp = `${local[3]}-${pad(local[2])}-${pad(local[1])}T${pad(local[4])}:${pad(local[5])}:${pad(local[6])}${VIETNAM_OFFSET}`;
    const date = new Date(stamp);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const isoLocal = ISO_LOCAL.exec(value);
  if (isoLocal !== null) {
    const date = new Date(`${isoLocal[1]}-${isoLocal[2]}-${isoLocal[3]}T${isoLocal[4]}:${isoLocal[5]}:${pad(isoLocal[6])}${VIETNAM_OFFSET}`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const dateOnly = ISO_DATE_ONLY.exec(value);
  if (dateOnly !== null) {
    const date = new Date(`${value}T00:00:00${VIETNAM_OFFSET}`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseEmail(text: string): string | null {
  const value = text.trim().toLowerCase();
  return EMAIL.test(value) && value.length <= 254 ? value : null;
}

export function blankToNull(text: string): string | null {
  const value = text.trim();
  return value === "" ? null : value;
}

export function parseYes(text: string): boolean {
  return ["có", "co", "x", "true", "yes", "1"].includes(text.trim().toLowerCase());
}

export function parsePostStatus(text: string): "published" | "draft" | null {
  const value = text.trim().toLowerCase();
  if (["đã đăng", "published", "công khai"].includes(value)) {
    return "published";
  }
  if (["nháp", "bản nháp", "draft", ""].includes(value)) {
    return "draft";
  }
  return null;
}
