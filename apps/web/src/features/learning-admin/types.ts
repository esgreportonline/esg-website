export interface LearningIssue {
  severity: "error" | "warning";
  tab: string;
  row: number | null;
  message: string;
}

export interface ReleaseSummary {
  id: string;
  version: string;
  status: "draft" | "published" | "archived";
  contentVersion: string | null;
  note: string | null;
  publishedAt: string | null;
  createdAt: string;
  questionCount: number;
  assetCount: number;
}

export interface ImportOutcome {
  ok: boolean;
  releaseId: string | null;
  issues: LearningIssue[];
  counts: { questions: number; assets: number };
}

export type Approval = "pending" | "changes" | "approved" | "rejected";
export type Industry = "general" | "manufacturing" | "education" | "food" | "hospitality";
export type Domain = "environment" | "social" | "governance" | "data_evidence" | "reporting_action";
export type QuestionFormat = "text" | "image" | "video";
export type Cluster = "esg" | "platform";

export interface PracticeCriterionDef {
  code: string;
  title: string;
  weight: number;
  required: boolean;
  description: string;
}

export interface PracticeTaskDef {
  code: string;
  level: number;
  industry: Industry;
  title: string;
  deliverables: string;
  format: string;
  condition: string;
  criteria: PracticeCriterionDef[];
}

export interface MatrixRow {
  total: number;
  esg: number;
  platform: number;
  minutes: number;
  note: string;
}

export interface ReleaseConfig {
  openLevels: number[];
  overallPassRate: number;
  platformPassRate: number;
  platformScoreShare: number;
  retryCooldownHours: number;
  readActiveSeconds: number;
  videoCoverageRatio: number;
  videoMaxSpeed: number;
  mandatoryVideos: string[];
  gateVersion: string;
  matrix: Record<string, MatrixRow>;
  practiceTasks: PracticeTaskDef[];
}

export interface QuestionItem {
  code: string;
  level: number;
  industry: Industry;
  cluster: Cluster;
  domain: Domain | null;
  format: QuestionFormat;
  topic: string;
  prompt: string;
  options: string[];
  answerKey: number[];
  explanation: string;
  assetCode: string | null;
  requiredStudy: boolean;
  requiredAssetCode: string | null;
  minSeconds: number;
  points: number;
  source: string;
  approval: Approval;
  reviewer: string | null;
  reviewedOn: string | null;
  note: string | null;
  position: number;
}

export interface QuestionSaveResult {
  question: QuestionItem;
  approvalReset: boolean;
}

export interface ReleaseAsset {
  code: string;
  kind: "image" | "video";
  title: string;
  description: string;
  durationSeconds: number;
  approval: Approval;
  mandatory: boolean;
  mandatoryPlatform: boolean;
  hasFile: boolean;
  mime: string | null;
  size: number | null;
  studyLevels: number[];
  questionCount: number;
  localeFiles: AssetLocaleFile[];
}

export type AssetLocale = "en" | "fr" | "zh";

export interface AssetLocaleFile {
  locale: AssetLocale;
  mime: string;
  size: number;
  durationSeconds: number;
}

export interface ReleaseDetail {
  release: ReleaseSummary;
  allowPending: boolean;
  config: ReleaseConfig;
  levels: {
    level: number;
    total: number;
    approved: number;
    esg: number;
    platform: number;
    withoutDomain: number;
  }[];
  assets: ReleaseAsset[];
  studyByLevel: { level: number; codes: string[] }[];
  issues: LearningIssue[];
}

export const APPROVAL_LABELS: Readonly<Record<Approval, string>> = {
  pending: "Chờ duyệt",
  changes: "Cần sửa",
  approved: "Đã duyệt",
  rejected: "Từ chối",
};

export const APPROVAL_TONES = {
  pending: "gray",
  changes: "amber",
  approved: "green",
  rejected: "red",
} as const;

export const INDUSTRY_LABELS: Readonly<Record<Industry, string>> = {
  general: "Chung",
  manufacturing: "Sản xuất",
  education: "Giáo dục",
  food: "Thực phẩm",
  hospitality: "Lưu trú",
};

export const DOMAIN_LABELS: Readonly<Record<Domain, string>> = {
  environment: "Môi trường",
  social: "Xã hội",
  governance: "Quản trị",
  data_evidence: "Dữ liệu và minh chứng",
  reporting_action: "Báo cáo và hành động",
};

export const CLUSTER_LABELS: Readonly<Record<Cluster, string>> = {
  esg: "Kiến thức ESG",
  platform: "Cách dùng nền tảng",
};

export const FORMAT_LABELS: Readonly<Record<QuestionFormat, string>> = {
  text: "Chữ",
  image: "Hình ảnh",
  video: "Video",
};

export function options<T extends string>(labels: Readonly<Record<T, string>>): { value: T; label: string }[] {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}

export const RELEASE_STATUS_LABELS = {
  draft: "Bản nháp",
  published: "Đang dùng",
  archived: "Đã lưu trữ",
} as const;

export const RELEASE_STATUS_TONES = {
  draft: "amber",
  published: "green",
  archived: "gray",
} as const;

export interface AdminCredential {
  id: string;
  credentialId: string;
  level: number;
  levelName: string;
  industry: string;
  recipientName: string;
  email: string | null;
  grade: string;
  scoreTotal: number;
  issuedAt: string;
  status: "issued" | "revoked";
  revokedAt: string | null;
  revokedReason: string | null;
  revokedBy: string | null;
  releaseVersion: string;
}

export type PracticeStatus = "submitted" | "revision" | "approved" | "rejected";

export const PRACTICE_STATUS_LABELS: Readonly<Record<PracticeStatus, string>> = {
  submitted: "Chờ chấm",
  revision: "Cần chỉnh sửa",
  approved: "Đã duyệt",
  rejected: "Chưa đạt",
};

export const PRACTICE_STATUS_TONES: Readonly<Record<PracticeStatus, "amber" | "blue" | "green" | "red">> = {
  submitted: "amber",
  revision: "blue",
  approved: "green",
  rejected: "red",
};

export interface PracticeQueueRow {
  id: string;
  email: string | null;
  recipientName: string;
  level: number;
  levelName: string;
  industry: string;
  taskCode: string;
  taskTitle: string;
  round: number;
  status: PracticeStatus;
  submittedAt: string;
  scorePercent: number | null;
  reviewerName: string | null;
}

export interface PracticeCriterionDef {
  code: string;
  title: string;
  weight: number;
  required: boolean;
  description: string;
}

export interface PracticeReviewData {
  scorePercent: number;
  requiredMet: boolean;
  decision: "approved" | "revision" | "rejected";
  comment: string;
  scores: { code: string; title: string; weight: number; required: boolean; score: number; comment: string }[];
  reviewedAt: string;
  reviewerName: string;
}

export interface PracticeDetailData extends PracticeQueueRow {
  summary: string;
  links: string[];
  files: { id: string; name: string | null; mime: string; size: number }[];
  task: {
    code: string;
    title: string;
    deliverables: string;
    format: string;
    condition: string;
    criteria: PracticeCriterionDef[];
  } | null;
  review: PracticeReviewData | null;
  history: { id: string; round: number; status: PracticeStatus; submittedAt: string; scorePercent: number | null }[];
}

export interface LearningStatsData {
  generatedAt: string;
  levels: {
    level: number;
    levelName: string;
    enrollments: number;
    attempts: number;
    passedTheory: number;
    passRate: number | null;
    averageScore: number | null;
    issued: number;
    revoked: number;
  }[];
  practice: {
    submitted: number;
    revision: number;
    approved: number;
    rejected: number;
    averageReviewHours: number | null;
    oldestWaitingAt: string | null;
  };
  issuedByDay: { day: string; total: number }[];
}
