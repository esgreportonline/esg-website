export const ADMIN_ROLES = ["admin", "content", "ops"] as const;
export const OTP_PURPOSES = ["email_verification"] as const;
export const USAGE_BUDGET_SCOPES = ["translation", "evidence_review", "evidence_review_user", "evidence_review_ip"] as const;
export const QUESTION_BANK_STATUSES = ["draft", "published", "archived"] as const;
export const QUESTION_TRACKS = ["profile", "core", "sector"] as const;
export const QUESTION_TIERS = ["basic", "extended"] as const;
export const QUESTION_REVIEW_STATUSES = ["pending", "changes", "approved", "rejected"] as const;
export const QUESTION_ROLLOUT_STATUSES = ["not_started", "in_progress", "testing", "done"] as const;
export const SECTOR_CODES = ["MAN", "RET", "SER", "ICT", "CON", "AGR", "EDU", "OTH"] as const;
export const QUESTION_SOURCES = ["PROFILE", "COMMON", ...SECTOR_CODES] as const;
export const QUESTION_PILLARS = ["E", "S", "G"] as const;
export const HEADCOUNT_TIERS = ["lt-10", "10-49", "50-199", "200-499", "gte-500"] as const;
export const CONSENT_KINDS = ["advisory", "verification", "matching", "research"] as const;
export const REFERENCE_PLACEMENTS = ["general", "strip", "group_e", "group_s", "group_g"] as const;
export const REFERENCE_GROUPS = ["E", "S", "G"] as const;
export const LOCALES = ["vi", "en", "fr", "zh"] as const;
export const TRANSLATION_LOCALES = ["en", "fr", "zh"] as const;
export const REPORT_STATUSES = ["draft", "exported"] as const;
export const EXPORT_STATUSES = ["draft", "complete"] as const;
export const REPORT_BRANDS = ["default", "brand"] as const;
export const FILE_KINDS = [
  "logo",
  "evidence",
  "export_pdf",
  "export_docx",
  "post_image",
  "post_cover",
  "learning_media",
  "practice_file",
  "press_video",
] as const;
export const EVIDENCE_REVIEW_STATUSES = ["pending", "valid", "invalid", "unchecked"] as const;
export const EVIDENCE_REVIEW_REASONS = [
  "blank_or_unreadable",
  "unrelated",
  "contradicts_answer",
  "looks_fabricated",
  "ai_unavailable",
  "ai_quota",
  "ai_error",
  "awaiting_report",
] as const;
export const LEARNING_RELEASE_STATUSES = ["draft", "published", "archived"] as const;
export const LEARNING_ASSET_KINDS = ["image", "video"] as const;
export const LEARNING_ATTEMPT_STATUSES = ["in_progress", "submitted"] as const;
export const LEARNING_PRACTICE_STATUSES = ["submitted", "revision", "approved", "rejected"] as const;
export const LEARNING_PRACTICE_DECISIONS = ["approved", "revision", "rejected"] as const;
export const LEARNING_CREDENTIAL_STATUSES = ["issued", "revoked"] as const;
export const LEARNING_FORMATS = ["text", "image", "video"] as const;
export const LEARNING_CLUSTERS = ["esg", "platform"] as const;
export const LEARNING_INDUSTRIES = ["general", "manufacturing", "education", "food", "hospitality"] as const;
export const LEARNING_APPROVALS = ["pending", "changes", "approved", "rejected"] as const;
export const LEARNING_DOMAINS = [
  "environment",
  "social",
  "governance",
  "data_evidence",
  "reporting_action",
] as const;
export const INQUIRY_KINDS = ["consulting", "verification"] as const;
export const INQUIRY_STATUSES = [
  "new",
  "contacting",
  "awaiting_customer",
  "scheduled",
  "quoted",
  "in_progress",
  "done",
  "declined",
  "invalid",
] as const;
export const INQUIRY_PRIORITIES = ["normal", "high", "urgent"] as const;
export const CONTACT_CONSENTS = ["yes", "no", "unconfirmed"] as const;
export const POST_STATUSES = ["draft", "published"] as const;
export const POST_SECTION_CODES = ["thanh-tuu", "tin-tuc"] as const;
export const PRESS_KINDS = ["video", "article"] as const;
export const FEATURED_CLIENT_DISPLAY_MODES = ["tabs", "all"] as const;
export const EMAIL_STATUSES = ["pending", "sent", "failed"] as const;
export const CARE_STATUSES = ["new", "contacting", "following_up", "converted", "closed"] as const;
export const FEEDBACK_KINDS = ["direct", "invite"] as const;
export const ACTOR_TYPES = ["user", "admin", "system"] as const;
export const JOB_STATUSES = ["running", "succeeded", "failed"] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];
export type OtpPurpose = (typeof OTP_PURPOSES)[number];
export type QuestionBankStatus = (typeof QUESTION_BANK_STATUSES)[number];
export type QuestionTrack = (typeof QUESTION_TRACKS)[number];
export type QuestionTier = (typeof QUESTION_TIERS)[number];
export type QuestionReviewStatus = (typeof QUESTION_REVIEW_STATUSES)[number];
export type QuestionRolloutStatus = (typeof QUESTION_ROLLOUT_STATUSES)[number];
export type SectorCode = (typeof SECTOR_CODES)[number];
export type QuestionSource = (typeof QUESTION_SOURCES)[number];
export type QuestionPillar = (typeof QUESTION_PILLARS)[number];
export type HeadcountTier = (typeof HEADCOUNT_TIERS)[number];
export type ConsentKind = (typeof CONSENT_KINDS)[number];
export type Locale = (typeof LOCALES)[number];
export type TranslationLocale = (typeof TRANSLATION_LOCALES)[number];
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export type ExportStatus = (typeof EXPORT_STATUSES)[number];
export type ReportBrand = (typeof REPORT_BRANDS)[number];
export type LearningReleaseStatus = (typeof LEARNING_RELEASE_STATUSES)[number];
export type LearningAssetKind = (typeof LEARNING_ASSET_KINDS)[number];
export type LearningAttemptStatus = (typeof LEARNING_ATTEMPT_STATUSES)[number];
export type LearningCredentialStatus = (typeof LEARNING_CREDENTIAL_STATUSES)[number];
export type LearningPracticeStatus = (typeof LEARNING_PRACTICE_STATUSES)[number];
export type LearningPracticeDecision = (typeof LEARNING_PRACTICE_DECISIONS)[number];
export type LearningFormat = (typeof LEARNING_FORMATS)[number];
export type LearningCluster = (typeof LEARNING_CLUSTERS)[number];
export type LearningIndustry = (typeof LEARNING_INDUSTRIES)[number];
export type LearningApproval = (typeof LEARNING_APPROVALS)[number];
export type LearningDomain = (typeof LEARNING_DOMAINS)[number];
export type FileKind = (typeof FILE_KINDS)[number];
export type InquiryKind = (typeof INQUIRY_KINDS)[number];
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];
export type InquiryPriority = (typeof INQUIRY_PRIORITIES)[number];
export type ContactConsent = (typeof CONTACT_CONSENTS)[number];
export type PostStatus = (typeof POST_STATUSES)[number];
export type PostSectionCode = (typeof POST_SECTION_CODES)[number];
export type PressKind = (typeof PRESS_KINDS)[number];
export type FeaturedClientDisplayMode = (typeof FEATURED_CLIENT_DISPLAY_MODES)[number];
export type EmailStatus = (typeof EMAIL_STATUSES)[number];
export type CareStatus = (typeof CARE_STATUSES)[number];
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export type ActorType = (typeof ACTOR_TYPES)[number];
export type JobStatus = (typeof JOB_STATUSES)[number];
export type EvidenceReviewStatus = (typeof EVIDENCE_REVIEW_STATUSES)[number];
export type EvidenceOverrideStatus = Extract<EvidenceReviewStatus, "valid" | "invalid">;
export type EvidenceReviewReason = (typeof EVIDENCE_REVIEW_REASONS)[number];
export type ReferencePlacement = (typeof REFERENCE_PLACEMENTS)[number];
export type ReferenceGroup = (typeof REFERENCE_GROUPS)[number];
