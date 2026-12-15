import type { LearningApproval, LearningDomain, LearningIndustry } from "../database/schema/index.js";

export const LEARNING_IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const LEARNING_LEVELS = [1, 2, 3, 4, 5] as const;
export const LEARNING_OPEN_LEVELS = [1] as const;
export const LEVEL_TABS = LEARNING_LEVELS.map((level) => ({ level, tab: `LEVEL_${level}` }));
export const QUESTIONS_HEADER = "Mã câu";
export const ASSETS_TAB = "HOC_LIEU";
export const ASSETS_HEADER = "Mã học liệu";
export const CONFIG_TAB = "CAU_HINH";
export const CONFIG_HEADER = "Mã cấu hình";
export const OVERVIEW_TAB = "TONG_QUAN";
export const DOMAIN_HEADER = "Nhóm năng lực";

export const INDUSTRY_LABELS: Readonly<Record<string, LearningIndustry>> = {
  chung: "general",
  "sản xuất": "manufacturing",
  "giáo dục": "education",
  "thực phẩm": "food",
  "lưu trú": "hospitality",
};

export const APPROVAL_LABELS: Readonly<Record<string, LearningApproval>> = {
  "chờ duyệt": "pending",
  "cần sửa": "changes",
  "đã duyệt": "approved",
  "từ chối": "rejected",
};

export const DOMAIN_LABELS: Readonly<Record<string, LearningDomain>> = {
  environment: "environment",
  social: "social",
  governance: "governance",
  data_evidence: "data_evidence",
  "data & evidence": "data_evidence",
  reporting_action: "reporting_action",
  "reporting & action": "reporting_action",
  "môi trường": "environment",
  "xã hội": "social",
  "quản trị": "governance",
};

export const REQUIRED_INDUSTRIES: readonly LearningIndustry[] = [
  "manufacturing",
  "education",
  "food",
  "hospitality",
];

export const PROGRESS_RATE_LIMIT = { limit: 120, windowSeconds: 60 } as const;
export const LEARNING_READ_RATE_LIMIT = { limit: 240, windowSeconds: 60 } as const;
export const PROGRESS_TOLERANCE_SECONDS = 2;
export const PROGRESS_MAX_CREDIT_SECONDS = 60;
export const VIDEO_END_TOLERANCE_SECONDS = 1.5;
export const KEPT_ARCHIVED_RELEASES = 2;
export const EXAM_START_RATE_LIMIT = { limit: 10, windowSeconds: 3600 } as const;
export const EXAM_SAVE_RATE_LIMIT = { limit: 240, windowSeconds: 60 } as const;
export const EXAM_SUBMIT_RATE_LIMIT = { limit: 20, windowSeconds: 60 } as const;
export const VERIFY_RATE_LIMIT = { limit: 60, windowSeconds: 60 } as const;
export const ATTEMPT_DEADLINE_GRACE_SECONDS = 10;
export const EMPTY_ATTEMPT_RETENTION_DAYS = 30;
export const PRACTICE_TAB = "BAI_THUC_HANH";
export const PRACTICE_HEADER = "Mã bài";
export const RUBRIC_TAB = "RUBRIC";
export const RUBRIC_HEADER = "Mã tiêu chí";
export const PRACTICE_PASS_SCORE = 80;
export const PRACTICE_REQUIRED_MIN = 2;
export const PRACTICE_MAX_SCORE = 4;
export const PRACTICE_SUMMARY_MAX = 6000;
export const PRACTICE_MAX_LINKS = 5;
export const PRACTICE_MAX_FILES = 3;
export const PRACTICE_SUBMIT_RATE_LIMIT = { limit: 10, windowSeconds: 3600 } as const;
export const PRACTICE_UPLOAD_RATE_LIMIT = { limit: 20, windowSeconds: 3600 } as const;
export const LEVEL_NAMES: Readonly<Record<number, string>> = {
  1: "Foundation",
  2: "Practitioner",
  3: "ESG Lead",
  4: "Industry Specialist",
  5: "Expert & Educator",
};
