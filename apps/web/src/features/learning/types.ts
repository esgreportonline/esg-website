export type LearningIndustry = "general" | "manufacturing" | "education" | "food" | "hospitality";

export interface CatalogAsset {
  code: string;
  kind: "image" | "video";
  title: string;
  durationSeconds: number;
}

export interface CatalogLevel {
  level: number;
  open: boolean;
  esgQuestions: number;
  platformQuestions: number;
  examQuestions: number;
  examMinutes: number;
  note: string;
  industries: LearningIndustry[];
  requiredAssets: CatalogAsset[];
}

export interface AssetProgress {
  code: string;
  completed: boolean;
  percent: number;
  coverageSeconds: number;
  activeSeconds: number;
}

export interface CourseView {
  enrollmentId: string;
  level: number;
  industry: LearningIndustry;
  displayName: string;
  open: boolean;
  assets: (CatalogAsset & { progress: AssetProgress })[];
  studyDone: boolean;
}

export interface AssetMeta extends CatalogAsset {
  description: string;
  required: boolean;
  readSeconds: number;
  maxSpeed: number;
  progress: AssetProgress;
  fileUrl: string;
}

export interface PlayedSegment {
  start: number;
  end: number;
  rate: number;
}

export interface ProgressPayload {
  assetCode: string;
  segments?: PlayedSegment[];
  activeSeconds?: number;
}
