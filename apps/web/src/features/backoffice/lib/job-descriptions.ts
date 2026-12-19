import { RETENTION } from "@esg/shared";

type Detail = Readonly<Record<string, unknown>> | null;

const DESCRIPTIONS: Readonly<Record<string, string>> = {
  "deliver-outbox": "Gửi những thư còn nằm trong hàng chờ.",
  "send-feedback-invites": "Gửi thư mời đánh giá sau khi xuất báo cáo.",
  "cleanup-otp-challenges": `Xóa mã xác nhận email đã hết hạn hoặc đã dùng quá ${RETENTION.expiredCodeDays} ngày.`,
  "cleanup-sessions": "Xóa phiên đăng nhập đã hết hạn.",
  "cleanup-guests": "Xóa tài khoản khách (học chưa xác nhận email) quá 45 ngày và đã hết phiên. Chứng nhận đã cấp vẫn tra cứu công khai được.",
  "cleanup-rate-limits": `Xóa bộ đếm chống thao tác dồn dập cũ hơn ${RETENTION.rateLimitDays} ngày.`,
  "cleanup-sent-emails": `Xóa khỏi danh sách thư đã gửi quá ${RETENTION.sentEmailDays} ngày.`,
  "cleanup-unattached-exports": `Xóa bản xuất và báo cáo chưa xác minh email quá ${RETENTION.unverifiedExportDays} ngày. Hồ sơ doanh nghiệp không còn báo cáo cũng bị xóa, trừ hồ sơ đã xác minh email hoặc có dữ liệu chăm sóc. Doanh nghiệp đang được bấm Giữ lại thì không bị dọn gì.`,
  "cleanup-orphan-files": `Dọn tệp tải lên mà không dùng quá ${RETENTION.unusedFileHours} giờ; xóa hẳn tệp đã bỏ quá ${RETENTION.removedFileDays} ngày.`,
  "cleanup-stale-drafts": `Xóa bản nháp khảo sát không cập nhật quá ${RETENTION.draftMonths} tháng.`,
  "cleanup-post-images": "Dọn ảnh đã gỡ khỏi bài viết.",
  "submit-expired-attempts": "Tự nộp và chấm các bài thi đã quá giờ làm bài.",
  "cleanup-empty-attempts": "Xóa lượt thi đã nộp mà không trả lời câu nào quá 30 ngày. Kết quả có câu trả lời và chứng nhận không bị xóa. Cũng đánh dấu xóa tệp bài thực hành không còn bài nộp nào dùng.",
  "translate-content": "Dịch máy những đoạn chữ mới.",
  "prune-translations": "Xóa bản dịch máy của đoạn chữ không còn dùng. Bản sửa tay được giữ.",
};

type Part = readonly [key: string, noun: string];

const RESULT_PARTS: Readonly<Record<string, readonly Part[]>> = {
  "cleanup-otp-challenges": [["deleted", "mã xác nhận"]],
  "cleanup-sessions": [["deleted", "phiên đăng nhập"]],
  "cleanup-guests": [["deleted", "tài khoản khách"]],
  "cleanup-rate-limits": [["deleted", "bộ đếm"]],
  "cleanup-sent-emails": [["deleted", "thư đã gửi"]],
  "cleanup-unattached-exports": [
    ["exports", "bản xuất"],
    ["reports", "báo cáo bỏ dở"],
    ["companies", "hồ sơ chưa xác minh, không còn báo cáo và dữ liệu chăm sóc"],
  ],
  "cleanup-orphan-files": [
    ["softDeleted", "tệp không dùng (chờ xóa hẳn)"],
    ["purged", "tệp xóa hẳn"],
  ],
  "cleanup-stale-drafts": [["deleted", "bản nháp"]],
  "cleanup-post-images": [["released", "ảnh (chờ xóa hẳn)"]],
  "cleanup-empty-attempts": [
    ["deleted", "lượt thi trống"],
    ["practiceFiles", "tệp bài thực hành mồ côi"],
  ],
  "prune-translations": [["removed", "bản dịch"]],
};

export function describeJob(name: string): string {
  return DESCRIPTIONS[name] ?? "";
}

export function describeJobResult(name: string, detail: Detail): string {
  const parts = RESULT_PARTS[name];
  if (parts === undefined || detail === null || detail["busy"] === true) {
    return "";
  }
  const counted = parts.flatMap(([key, noun]) => {
    const value = detail[key];
    return typeof value === "number" && value > 0 ? [`${value} ${noun}`] : [];
  });
  return counted.length === 0
    ? "Không có gì cần dọn."
    : `Đã dọn: ${counted.join(", ")}.`;
}
