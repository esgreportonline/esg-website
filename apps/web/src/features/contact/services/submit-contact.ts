import { HEADCOUNT_TIERS, INDUSTRY_SOURCES } from "@esg/shared";
import type { InquiryKind } from "@esg/shared";

import { getReportCode } from "@/features/company";
import { msg } from "@/features/locale";
import { ApiError, apiJson, apiSend } from "@/lib/api-client";

import type { InquiryFormValues } from "../constants";

export class SubmitContactError extends Error {
  readonly fields: Record<string, string>;

  constructor(message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "SubmitContactError";
    this.fields = fields;
  }
}

const INQUIRY_ERROR = msg("Không gửi được yêu cầu. Vui lòng thử lại sau.");
const FEEDBACK_ERROR = msg("Không gửi được ý kiến. Vui lòng thử lại sau.");
const INVALID_INQUIRY = msg(
  "Thông tin yêu cầu chưa hợp lệ. Vui lòng kiểm tra lại và để lại ít nhất email hoặc số điện thoại.",
);
const INVALID_FEEDBACK = msg("Vui lòng chọn mức đánh giá từ 1 đến 5.");

const SECTOR_BY_INDUSTRY: Readonly<Record<string, string>> = INDUSTRY_SOURCES;

function isHeadcountTier(value: string): boolean {
  return Object.hasOwn(HEADCOUNT_TIERS, value);
}

function toFailure(error: unknown, fallback: string, invalid: string): SubmitContactError {
  if (error instanceof ApiError) {
    const message =
      error.code === "invalid_inquiry" || error.code === "invalid_feedback"
        ? invalid
        : error.code === "rate_limited" || error.code === "network_error"
          ? error.message
          : fallback;
    return new SubmitContactError(message, error.fields);
  }
  return new SubmitContactError(fallback);
}

export async function submitInquiry(
  kind: InquiryKind,
  values: InquiryFormValues,
  contactConsent: boolean,
): Promise<void> {
  const sector = SECTOR_BY_INDUSTRY[values.industry];
  const reportCode = getReportCode();
  try {
    await apiSend("/inquiries", "POST", {
      kind,
      companyName: values.name,
      contactEmail: values.email,
      contactPhone: values.phone,
      message: values.description,
      contactConsent,
      ...(isHeadcountTier(values.headcount) ? { headcountTier: values.headcount } : {}),
      ...(sector === undefined ? {} : { sector }),
      ...(reportCode === null ? {} : { reportCode }),
    });
  } catch (error) {
    throw toFailure(error, INQUIRY_ERROR, INVALID_INQUIRY);
  }
}

export async function submitFeedback(values: {
  rating: number;
  comment: string;
  email: string;
}): Promise<void> {
  try {
    await apiSend("/feedback", "POST", values);
  } catch (error) {
    throw toFailure(error, FEEDBACK_ERROR, INVALID_FEEDBACK);
  }
}

export async function submitInviteFeedback(
  token: string,
  values: { rating: number; comment: string },
): Promise<void> {
  try {
    await apiSend(`/feedback/invite/${encodeURIComponent(token)}`, "POST", values);
  } catch (error) {
    throw toFailure(error, FEEDBACK_ERROR, INVALID_FEEDBACK);
  }
}

export async function inspectFeedbackInvite(token: string): Promise<boolean> {
  try {
    await apiJson(`/feedback/invite/${encodeURIComponent(token)}`, { cache: "no-store" });
    return true;
  } catch {
    return false;
  }
}
