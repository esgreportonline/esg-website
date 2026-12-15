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
