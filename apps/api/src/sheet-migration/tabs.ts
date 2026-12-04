import type { TabRequest } from "./sheet-reader.js";

export const TAB = {
  companies: "Data khách hàng",
  inquiries: "Đăng ký Tư vấn & Kiểm định",
  feedback: "Góp ý",
  exports: "Báo cáo đã xuất",
  snapshots: "Nội dung khảo sát",
  stats: "Số liệu thành tựu",
  translations: "Bản dịch",
  posts: "Bài viết",
} as const;

export const TAB_REQUESTS: readonly TabRequest[] = [
  { tab: TAB.companies, keyColumn: "Mã báo cáo" },
  { tab: TAB.inquiries, keyColumn: "Mã yêu cầu" },
  { tab: TAB.feedback, keyColumn: "Mã góp ý" },
  { tab: TAB.exports, keyColumn: "Mã lần xuất" },
  { tab: TAB.snapshots, keyColumn: "Mã lần xuất" },
  { tab: TAB.stats, keyColumn: "Thứ tự" },
  { tab: TAB.translations, keyColumn: "Mã băm" },
  { tab: TAB.posts, keyColumn: "Mã bài" },
];

export const KNOWN_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  [TAB.companies]: [
    "Mã báo cáo", "Ngày tạo", "Trạng thái hồ sơ", "Doanh nghiệp", "Mã số thuế", "Lĩnh vực",
    "Quy mô nhân sự", "Địa chỉ", "Năm báo cáo", "Kỳ báo cáo", "Phạm vi báo cáo", "Người liên hệ",
    "Email", "Điện thoại", "Nhu cầu tư vấn", "Nhu cầu thẩm định", "Đồng ý kết nối B2B",
    "Đồng ý tổng hợp dữ liệu", "Link hồ sơ bảo mật", "Email đã xác thực",
  ],
  [TAB.inquiries]: [
    "Mã yêu cầu", "Loại yêu cầu", "Thời gian gửi", "Trạng thái xử lý", "Mức ưu tiên", "Nguồn gửi",
    "Đồng ý liên hệ", "Thời điểm đồng ý", "Phiên bản form", "Đồng bộ lúc", "Tên doanh nghiệp",
    "Thông tin / nhu cầu", "Quy mô nhân sự", "Ngành nghề", "Số điện thoại", "Email",
  ],
  [TAB.feedback]: ["Mã góp ý", "Thời gian gửi", "Ý kiến", "Email", "Đã gửi email mời góp ý", "Nguồn gửi", "Phiên bản form"],
  [TAB.exports]: [
    "Mã lần xuất", "Mã báo cáo", "Thời gian", "Ngôn ngữ", "Trạng thái", "Doanh nghiệp", "Giao diện",
    "Id file PDF", "Id file Word", "Tên file PDF", "Tên file Word", "Link file PDF", "Link file Word",
    "Email đã xác thực",
  ],
  [TAB.posts]: [
    "Mã bài", "Mục", "Slug", "Chuyên mục", "Tiêu đề", "Tóm tắt", "Ảnh bìa", "Tác giả", "Phút đọc",
    "Ngày đăng", "Nổi bật", "Đọc nhiều", "Chuyên đề", "Trạng thái", "Nội dung (JSON)", "Lượt tim", "Cập nhật lúc",
  ],
  [TAB.snapshots]: ["Mã lần xuất", "Phần", "Nội dung"],
  [TAB.stats]: ["Thứ tự", "Giá trị", "Nhãn"],
  [TAB.translations]: [
    "Mã băm", "Chữ gốc (vi)", "en", "fr", "zh", "en (sửa tay)", "fr (sửa tay)", "zh (sửa tay)", "Cập nhật lúc",
  ],
};
