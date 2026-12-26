import type { EvidenceReviewReason } from "@esg/shared";

import { msg } from "@/features/locale";

export const REVIEW_REASON_TEXT: Readonly<Record<EvidenceReviewReason, string>> = {
  blank_or_unreadable: msg("Tệp trống hoặc không đọc được."),
  unrelated: msg("Nội dung chưa liên quan đến câu hỏi."),
  contradicts_answer: msg("Nội dung chưa khớp với câu trả lời."),
  looks_fabricated: msg("Tệp có dấu hiệu là mẫu hoặc chưa hoàn chỉnh."),
  admin_rejected: msg("Tệp chưa được chấp nhận sau khi nhân viên xem xét."),
  ai_unavailable: msg("Tệp này chưa được kiểm tra."),
  awaiting_report: msg("Tệp sẽ được AI kiểm tra khi bạn tạo báo cáo."),
  ai_quota: msg("Hệ thống đang bận nên chưa kiểm tra được tệp này."),
  ai_error: msg("Chưa kiểm tra được tệp này."),
};

export function canRecheck(reason: EvidenceReviewReason | null): boolean {
  return reason === "ai_quota" || reason === "ai_error";
}
