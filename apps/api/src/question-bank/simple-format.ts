import {
  BANK_INPUT_TYPE_LABELS,
  BANK_PROFILE_INPUT_TYPES,
  BANK_REVIEW_LABELS,
  INPUT_TYPES,
} from "@esg/shared/node";

import type { QuestionPillar, QuestionTrack } from "../database/schema/index.js";
import {
  BANK_TABS,
  BASIC_LABEL,
  EXTENDED_LABEL,
  OPTIONAL_LABEL,
  REQUIRED_LABEL,
} from "./question-bank.constants.js";

export const GUIDE_TAB_NAME = "Hướng dẫn";
export const LISTS_TAB_NAME = "Danh mục";
export const SOURCE_VERSION_LABEL = "Tải từ phiên bản";
export const TEMPLATE_FILE_NAME = "mau-bo-cau-hoi.xlsx";

export const PILLAR_CHOICES: Readonly<Record<QuestionPillar, string>> = {
  E: "E · Môi trường",
  S: "S · Xã hội",
  G: "G · Quản trị",
};

export const REQUIRED_CHOICES = [REQUIRED_LABEL, OPTIONAL_LABEL] as const;
export const TIER_CHOICES = [BASIC_LABEL, EXTENDED_LABEL] as const;
export const REVIEW_CHOICES: readonly string[] = Object.values(BANK_REVIEW_LABELS);

export type ChoiceList = "pillar" | "surveyType" | "profileType" | "required" | "tier" | "review";

export type SimpleColumnKey =
  | "code"
  | "pillar"
  | "topic"
  | "text"
  | "guidance"
  | "evidenceHint"
  | "improvementHint"
  | "inputType"
  | "unit"
  | "required"
  | "declarationLevel"
  | "reviewStatus"
  | "reviewNote"
  | "reviewedBy"
  | "reviewedOn";

export interface SimpleColumn {
  readonly key: SimpleColumnKey;
  readonly header: string;
  readonly width: number;
  readonly maxLength: number | null;
  readonly list: ChoiceList | null;
  readonly meaning: string;
  readonly whenEmpty: string;
}

function column(
  key: SimpleColumnKey,
  header: string,
  width: number,
  meaning: string,
  whenEmpty: string,
  extra: { maxLength?: number; list?: ChoiceList } = {},
): SimpleColumn {
  return {
    key,
    header,
    width,
    meaning,
    whenEmpty,
    maxLength: extra.maxLength ?? null,
    list: extra.list ?? null,
  };
}

export const SIMPLE_COLUMNS: readonly SimpleColumn[] = [
  column("code", "Mã câu", 12, "Mã định danh của câu. Câu trả lời của doanh nghiệp được lưu theo mã này.", "Câu mới: hệ thống tự cấp mã."),
  column("pillar", "Trụ cột", 18, "Câu thuộc Môi trường, Xã hội hay Quản trị. Tab Hồ sơ không có cột này.", "Bắt buộc điền.", { list: "pillar" }),
  column("topic", "Chủ đề", 24, "Tên nhóm hiển thị, ví dụ: Năng lượng. Các câu cùng chủ đề nên đặt liền nhau.", "Được để trống.", { maxLength: 200 }),
  column("text", "Câu hỏi", 60, "Nội dung doanh nghiệp nhìn thấy.", "Bắt buộc điền.", { maxLength: 2000 }),
  column("guidance", "Hướng dẫn điền", 50, "Giải thích cách trả lời.", "Được để trống.", { maxLength: 4000 }),
  column("evidenceHint", "Bằng chứng gợi ý", 40, "Gợi ý tài liệu doanh nghiệp có thể dùng làm minh chứng.", "Được để trống.", { maxLength: 4000 }),
  column("improvementHint", "Gợi ý cải thiện", 45, "Gợi ý việc nên làm khi doanh nghiệp còn thiếu.", "Được để trống.", { maxLength: 4000 }),
  column("inputType", "Loại trả lời", 34, "Cách doanh nghiệp trả lời. Chọn trong danh sách.", "Tab Hồ sơ: Văn bản. Tab khác: Thực hành.", { list: "surveyType" }),
  column("unit", "Đơn vị", 12, "Đơn vị của câu số liệu, ví dụ: kWh.", "Được để trống.", { maxLength: 50 }),
  column("required", "Bắt buộc", 12, "Doanh nghiệp có phải trả lời câu này không.", `${REQUIRED_LABEL}.`, { list: "required" }),
  column("declarationLevel", "Mức khai báo", 15, "Mở rộng chỉ hỏi doanh nghiệp từ 50 người.", `${BASIC_LABEL}.`, { list: "tier" }),
  column("reviewStatus", "Trạng thái duyệt", 17, "Chỉ câu Đã duyệt mới hiện trong khảo sát.", "Chờ duyệt.", { list: "review" }),
  column("reviewNote", "Góp ý", 30, "Ghi chú khi duyệt.", "Được để trống.", { maxLength: 4000 }),
  column("reviewedBy", "Người duyệt", 18, "Tên người duyệt.", "Câu mới được duyệt: điền tên người nhập file.", { maxLength: 100 }),
  column("reviewedOn", "Ngày duyệt", 14, "Dạng ngày/tháng/năm, ví dụ: 28/11/2026.", "Câu mới được duyệt: điền ngày nhập file."),
];

export function columnsFor(track: QuestionTrack): readonly SimpleColumn[] {
  return track === "profile"
    ? SIMPLE_COLUMNS.filter((item) => item.key !== "pillar")
    : SIMPLE_COLUMNS;
}

export function headerOf(key: SimpleColumnKey): string {
  return SIMPLE_COLUMNS.find((item) => item.key === key)?.header ?? key;
}

export function inputTypesFor(track: QuestionTrack): readonly string[] {
  return track === "profile" ? [...INPUT_TYPES, ...BANK_PROFILE_INPUT_TYPES] : INPUT_TYPES;
}

export function inputTypeLabel(value: string): string {
  return BANK_INPUT_TYPE_LABELS[value] ?? value;
}

export const SIMPLE_CONTENT_TABS: readonly string[] = BANK_TABS.map((tab) => tab.tabName);
