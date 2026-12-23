import type {
  LearningApproval,
  LearningAssetKind,
  LearningCluster,
  LearningConfig,
  LearningDomain,
  LearningFormat,
  LearningIndustry,
  PracticeTask,
} from "../database/schema/index.js";

export interface ParsedAsset {
  code: string;
  kind: LearningAssetKind;
  title: string;
  description: string;
  durationSeconds: number;
  mandatoryPlatform: boolean;
  approval: LearningApproval;
}

export interface ParsedQuestion {
  code: string;
  level: number;
  industry: LearningIndustry;
  cluster: LearningCluster;
  domain: LearningDomain | null;
  format: LearningFormat;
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
  approval: LearningApproval;
  reviewer: string | null;
  reviewedOn: string | null;
  note: string | null;
  position: number;
}

export interface LearningIssue {
  severity: "error" | "warning";
  tab: string;
  row: number | null;
  message: string;
}

export interface ParsedLearning {
  contentVersion: string | null;
  config: LearningConfig;
  practiceTasks: PracticeTask[];
  assets: ParsedAsset[];
  questions: ParsedQuestion[];
  issues: LearningIssue[];
}
