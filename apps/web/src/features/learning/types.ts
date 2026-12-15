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

export interface QuestionView {
  code: string;
  prompt: string;
  format: "text" | "image" | "video";
  multi: boolean;
  options: string[];
  asset: { code: string; kind: "image" | "video"; fileUrl: string } | null;
}

export interface DomainScore {
  domain: "environment" | "social" | "governance" | "data_evidence" | "reporting_action";
  score: number | null;
  earned: number;
  max: number;
}

export interface ResultView {
  scoreTotal: number;
  scoreEsg: number;
  scorePlatform: number;
  passedTheory: boolean;
  grade: string;
  correct: number;
  total: number;
  domains: DomainScore[];
  reviewTopics: string[];
  credentialId: string | null;
  pendingPractice: boolean;
  submittedAt: string;
}

export interface AttemptView {
  id: string;
  level: number;
  industry: LearningIndustry;
  status: "in_progress" | "submitted";
  startedAt: string;
  deadlineAt: string;
  serverNow: string;
  questions: QuestionView[];
  answers: Record<string, number[]>;
  result: ResultView | null;
}

export type ExamState = "not_open" | "certified" | "in_progress" | "cooldown" | "pending_practice" | "ready";

export interface ExamOverview {
  enrollmentId: string;
  state: ExamState;
  attemptId: string | null;
  retryAt: string | null;
  credentialId: string | null;
  last: { attemptId: string; submittedAt: string; scoreTotal: number; passedTheory: boolean } | null;
}

export interface CredentialView {
  credentialId: string;
  level: number;
  levelName: string;
  industry: LearningIndustry;
  recipientName: string;
  grade: string;
  scoreTotal: number;
  scoreEsg: number;
  scorePlatform: number;
  domains: DomainScore[];
  issuedAt: string;
  status: "issued" | "revoked";
  revokedAt: string | null;
}

export interface PublicCredentialView {
  credentialId: string;
  recipientName: string;
  level: number;
  levelName: string;
  industry: LearningIndustry;
  issuedAt: string;
  status: "issued" | "revoked";
  revokedAt: string | null;
  issuer: string;
}

export interface PracticeCriterion {
  code: string;
  title: string;
  weight: number;
  required: boolean;
  description: string;
}

export interface PracticeTaskView {
  code: string;
  title: string;
  deliverables: string;
  format: string;
  condition: string;
  criteria: PracticeCriterion[];
}

export interface PracticeFile {
  id: string;
  name: string | null;
  mime: string;
  size: number;
}

export interface PracticeReview {
  scorePercent: number;
  requiredMet: boolean;
  decision: "approved" | "revision" | "rejected";
  comment: string;
  scores: { code: string; title: string; weight: number; required: boolean; score: number; comment: string }[];
  reviewedAt: string;
  reviewerName: string;
}

export interface PracticeSubmission {
  id: string;
  round: number;
  status: "submitted" | "revision" | "approved" | "rejected";
  submittedAt: string;
  summary: string;
  links: string[];
  files: PracticeFile[];
  review: PracticeReview | null;
}

export interface PracticeOverview {
  enrollmentId: string;
  level: number;
  levelName: string;
  industry: LearningIndustry;
  state: "certified" | "theory_required" | "can_submit" | "waiting";
  task: PracticeTaskView | null;
  passScore: number;
  requiredMin: number;
  credentialId: string | null;
  submissions: PracticeSubmission[];
}
