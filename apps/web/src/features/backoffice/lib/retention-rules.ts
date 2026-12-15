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
    hint: `Xác minh email là bước người làm khảo sát nhập mã 6 số gửi tới email của họ, thực hiện trong ${RETENTION.verifyAfterExportDays} ngày sau khi xuất báo cáo. Quá hạn thì phải xuất lại rồi mới xác minh được. Quản trị không làm thay được. Dữ liệu chăm sóc là một trong bốn thứ: trạng thái khác Mới, ghi chú, người phụ trách, lịch hẹn liên hệ.`,
    rules: [
      {
        title: "Hồ sơ doanh nghiệp",
        when: `Chỉ khi hồ sơ chưa xác minh email, chưa có dữ liệu chăm sóc và báo cáo cuối cùng bị dọn do một trong hai trường hợp ngay bên dưới. Hồ sơ được giữ nhờ dữ liệu chăm sóc mà sau đó bị bỏ hết dữ liệu này thì xóa sau ${RETENTION.emptyCompanyDays} ngày.`,
        lost: "Hồ sơ biến khỏi danh sách Doanh nghiệp, cùng thông tin liên hệ, logo và lịch sử đồng ý. Yêu cầu tư vấn và phản hồi vẫn còn nhưng không còn gắn với hồ sơ.",
        keep: "Doanh nghiệp xác minh email: hồ sơ không bao giờ tự xóa nữa. Hoặc lưu dữ liệu chăm sóc cho hồ sơ: việc dọn tự động sẽ giữ hồ sơ và chỉ xóa báo cáo quá hạn. Hoặc bấm Giữ lại, không tự xóa trong trang hồ sơ: hồ sơ, báo cáo và bản xuất đều được giữ.",
        important: true,
      },
      {
        title: "Bản xuất báo cáo chưa xác minh email",
        when: `${RETENTION.unverifiedExportDays} ngày sau khi xuất.`,
        lost: "Tệp PDF, tệp Word và câu trả lời lưu kèm lần xuất đó.",
        keep: "Người làm khảo sát xác minh email. Hoặc bấm Giữ lại, không tự xóa trong hồ sơ doanh nghiệp. Hoặc tải PDF và Word về trước hạn ghi ở nhãn Xóa sau.",
      },
      {
        title: "Báo cáo bỏ dở, chưa xuất lần nào",
        when: `${RETENTION.unverifiedReportDays} ngày sau khi doanh nghiệp khai thông tin, nếu chưa xuất và chưa xác minh email.`,
        lost: "Mã báo cáo đã cấp và dữ liệu đi kèm.",
        keep: "Người làm khảo sát xuất báo cáo rồi xác minh email. Hoặc bấm Giữ lại, không tự xóa trong hồ sơ doanh nghiệp.",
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
  "Báo cáo đã xác minh email (chỉ mất khi người dùng tự xóa hoặc quản trị viên xóa hồ sơ).",
  "Hồ sơ doanh nghiệp đã xác minh email, kể cả khi người dùng đã xóa hết báo cáo (chỉ quản trị viên xóa được).",
  "Doanh nghiệp đang được bấm Giữ lại, không tự xóa: hồ sơ, báo cáo và bản xuất đều không bị dọn cho đến khi bỏ giữ.",
  "Hồ sơ doanh nghiệp đã có dữ liệu chăm sóc (việc dọn tự động không xóa hồ sơ, chỉ xóa báo cáo quá hạn).",
  "Yêu cầu tư vấn và ghi chú của yêu cầu.",
  "Phản hồi, đánh giá.",
  "Bài viết (kể cả bản nháp) và số liệu thành tựu.",
  "Bản dịch bạn sửa tay.",
  "Mọi phiên bản bộ câu hỏi.",
  "Tiến độ xem/đọc học liệu và hồ sơ ghi danh của học viên (chỉ mất khi tài khoản bị xóa).",
  "Câu hỏi và nội dung của mọi phiên bản học (ảnh, video chỉ giữ cho phiên bản đang dùng và 2 phiên bản lưu trữ gần nhất).",
  "Tài khoản quản trị và tài khoản người dùng.",
  "Nhật ký thao tác.",
  "Thư gửi lỗi.",
];

export const MANUAL_REMOVALS: readonly string[] = [
  "Bài viết (lượt thích mất theo).",
  "Bản nháp bộ câu hỏi và câu hỏi trong bản nháp. Nhập file Excel có số phiên bản trùng một bản nháp sẽ thay bản nháp đó.",
  "Bản nháp nội dung học và các tệp ảnh, video chỉ thuộc bản nháp đó. Nhập file Excel mới sẽ thay bản nháp cũ, giữ lại học liệu đã tải theo mã.",
  "Thư gửi lỗi và tệp thừa ở mục Trạng thái và cài đặt.",
  "Người dùng tự xóa báo cáo, tệp minh chứng hoặc bản nháp của họ. Hồ sơ doanh nghiệp đã xác minh email vẫn được giữ.",
  "Hồ sơ doanh nghiệp, bằng nút Xóa hồ sơ trong trang hồ sơ (chỉ quản trị viên). Báo cáo, tệp, minh chứng và bản nháp của các báo cáo đó mất theo; yêu cầu tư vấn và phản hồi vẫn còn.",
];
