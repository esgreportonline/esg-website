import { RETENTION } from "@esg/shared";

export interface RetentionRule {
  title: string;
  when: string;
  lost: string;
  keep: string;
  important?: boolean;
}

export interface RetentionGroup {
  title: string;
  hint: string;
  rules: readonly RetentionRule[];
}

export const RETENTION_GROUPS: readonly RetentionGroup[] = [
  {
    title: "Doanh nghiệp và báo cáo",
    hint: `Xác minh email là bước người làm khảo sát nhập mã 6 số gửi tới email của họ, thực hiện trong ${RETENTION.verifyAfterExportHours} giờ sau khi xuất báo cáo. Đã quá giờ thì xuất lại rồi xác minh. Quản trị không làm thay được.`,
    rules: [
      {
        title: "Hồ sơ doanh nghiệp",
        when: "Khi doanh nghiệp không còn báo cáo nào, do một trong hai trường hợp ngay bên dưới, hoặc do người dùng tự xóa báo cáo cuối cùng.",
        lost: "Hồ sơ biến khỏi danh sách Doanh nghiệp, cùng thông tin liên hệ, logo, lịch sử đồng ý, trạng thái chăm sóc, ghi chú, người phụ trách và lịch hẹn. Yêu cầu tư vấn và phản hồi vẫn còn nhưng không còn gắn với hồ sơ.",
        keep: "Doanh nghiệp xác minh email. Hoặc trước hạn, lọc Chờ tự xóa ở mục Doanh nghiệp rồi bấm Xuất Excel để lưu thông tin liên hệ, trạng thái và ghi chú chăm sóc.",
        important: true,
      },
      {
        title: "Bản xuất báo cáo chưa xác minh email",
        when: `${RETENTION.unverifiedExportDays} ngày sau khi xuất.`,
        lost: "Tệp PDF, tệp Word và câu trả lời lưu kèm lần xuất đó.",
        keep: "Người làm khảo sát xác minh email. Hoặc mở hồ sơ doanh nghiệp, tải PDF và Word về trước hạn ghi ở nhãn Xóa sau.",
      },
      {
        title: "Báo cáo bỏ dở, chưa xuất lần nào",
        when: `${RETENTION.unverifiedReportDays} ngày sau khi doanh nghiệp khai thông tin, nếu chưa xuất và chưa xác minh email.`,
        lost: "Mã báo cáo đã cấp và dữ liệu đi kèm.",
        keep: "Người làm khảo sát xuất báo cáo rồi xác minh email.",
      },
      {
        title: "Bản nháp khảo sát lưu trên hệ thống",
        when: `Sau ${RETENTION.draftMonths} tháng không được cập nhật.`,
        lost: "Câu trả lời đang làm dở của người dùng đó.",
        keep: "Người dùng mở và lưu lại bản nháp.",
      },
    ],
  },
  {
    title: "Bài viết, ảnh và bản dịch",
    hint: "Dành cho người biên tập nội dung.",
    rules: [
      {
        title: "Ảnh đã tải lên nhưng bài chưa được lưu",
        when: `${RETENTION.unusedFileHours} giờ sau khi tải lên.`,
        lost: "Ảnh đó.",
        keep: "Bấm Lưu nháp hoặc Đăng bài sau khi thêm ảnh.",
      },
      {
        title: "Ảnh đã gỡ khỏi bài, hoặc thuộc bài đã xóa",
        when: `Ngừng dùng ngay nếu không bài nào khác dùng, xóa hẳn sau ${RETENTION.removedFileDays} ngày.`,
        lost: "Ảnh đó trên máy chủ.",
        keep: "Giữ ảnh gốc trên máy của bạn để tải lên lại khi cần.",
      },
      {
        title: "Bản dịch máy không còn dùng",
        when: "Mỗi ngày, với đoạn chữ không còn trong bộ câu hỏi đang xuất bản, bài viết hay số liệu.",
        lost: "Bản máy dịch của đoạn đó. Bản bạn sửa tay luôn được giữ.",
        keep: "Không cần làm gì. Đoạn chữ được dùng lại thì hệ thống dịch lại.",
      },
    ],
  },
];

export const TECHNICAL_RULES: readonly { title: string; when: string }[] = [
  {
    title: "Thư đã gửi thành công (chỉ dòng trong danh sách, thư đã tới người nhận)",
    when: `Sau ${RETENTION.sentEmailDays} ngày, dọn mỗi tuần một lần.`,
  },
  {
    title: "Mã xác nhận email",
    when: `${RETENTION.expiredCodeDays} ngày sau khi hết hạn hoặc đã dùng.`,
  },
  {
    title: "Phiên đăng nhập đã hết hạn (chỉ cần đăng nhập lại)",
    when: "Dọn mỗi giờ.",
  },
  {
    title: "Bộ đếm chống thao tác dồn dập",
    when: `Sau ${RETENTION.rateLimitDays} ngày.`,
  },
];

export const KEPT_ITEMS: readonly string[] = [
  "Báo cáo đã xác minh email và hồ sơ doanh nghiệp của báo cáo đó (chỉ mất khi chính người dùng xóa).",
  "Yêu cầu tư vấn và ghi chú của yêu cầu.",
  "Phản hồi, đánh giá.",
  "Bài viết (kể cả bản nháp) và số liệu thành tựu.",
  "Bản dịch bạn sửa tay.",
  "Mọi phiên bản bộ câu hỏi.",
  "Tài khoản quản trị và tài khoản người dùng.",
  "Nhật ký thao tác.",
  "Thư gửi lỗi.",
];

export const MANUAL_REMOVALS: readonly string[] = [
  "Bài viết (lượt thích mất theo).",
  "Bản nháp bộ câu hỏi và câu hỏi trong bản nháp. Nhập file Excel có số phiên bản trùng một bản nháp sẽ thay bản nháp đó.",
  "Thư gửi lỗi và tệp thừa ở mục Trạng thái và cài đặt.",
  "Người dùng tự xóa báo cáo, tệp minh chứng hoặc bản nháp của họ.",
];
