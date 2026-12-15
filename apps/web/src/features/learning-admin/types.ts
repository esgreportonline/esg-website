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

export interface ReleaseDetail {
  release: ReleaseSummary;
  allowPending: boolean;
  levels: {
    level: number;
    total: number;
    approved: number;
    esg: number;
    platform: number;
    withoutDomain: number;
  }[];
  assets: {
    code: string;
    kind: "image" | "video";
    title: string;
    durationSeconds: number;
    approval: string;
    mandatory: boolean;
    hasFile: boolean;
    mime: string | null;
    size: number | null;
  }[];
  issues: LearningIssue[];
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
