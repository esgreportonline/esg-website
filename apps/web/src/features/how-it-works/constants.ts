import { msg } from "@/features/locale";

export interface HowItWorksStep {
  readonly title: string;
  readonly description: string;
}

export const HOW_IT_WORKS_STEPS: readonly HowItWorksStep[] = [
  {
    title: msg("Nhập thông tin doanh nghiệp"),
    description:
      msg("Điền tên, lĩnh vực, quy mô nhân sự, địa chỉ, kỳ báo cáo và năm báo cáo ở cột bên trái, rồi bấm Lưu thông tin doanh nghiệp. Các mục có dấu * là bắt buộc. Lĩnh vực và quy mô quyết định bộ câu hỏi bạn sẽ thấy."),
  },
  {
    title: msg("Trả lời các câu hỏi"),
    description:
      msg("Bộ câu hỏi chia thành ba phần Môi trường, Xã hội, Quản trị, mỗi phần có nhiều nhóm và bạn có thể làm theo thứ tự bất kỳ. Mỗi câu có các lựa chọn. Có một số lựa chọn yêu cầu mô tả và đính kèm tệp bằng chứng (PDF hoặc ảnh). Cột bên phải hiện hướng dẫn cho từng câu."),
  },
  {
    title: msg("Lưu bản nháp"),
    description:
      msg("Hệ thống tự lưu khi bạn trả lời xong một nhóm, hoặc bạn có thể bấm Lưu bản nháp bất cứ lúc nào. Mặc định bản nháp nằm trong trình duyệt này, tệp bằng chứng chưa được lưu và cần tải lại. Nếu xác nhận email, bản nháp và tệp bằng chứng được lưu trên máy chủ để bạn làm tiếp ở thiết bị khác."),
  },
  {
    title: msg("Kế hoạch cải thiện ESG (tùy chọn)"),
    description:
      msg("Trước khi xuất báo cáo, bạn có thể thêm các đầu việc cải thiện: công việc, người phụ trách, hạn hoàn thành và trạng thái. Có thể thêm nhanh từ đề xuất của hệ thống. Bỏ trống thì báo cáo không có phần kế hoạch."),
  },
  {
    title: msg("Xem trước và tạo báo cáo"),
    description:
      msg("Bấm Xem bản nháp để xem file PDF sẽ được xuất. Khi đã điền đủ, bấm Tạo báo cáo để tải về bản PDF hoặc Word. Nếu còn thiếu, hệ thống liệt kê từng mục và đưa bạn tới đúng chỗ cần điền; báo cáo chưa đủ thông tin vẫn xuất được nhưng mang chữ Bản nháp. Bấm Mẫu báo cáo để xem một báo cáo hoàn chỉnh làm ví dụ."),
  },
  {
    title: msg("Xác nhận email để xem lại báo cáo"),
    description:
      msg("Trong hộp thoại tải báo cáo, bạn có thể nhập email và mã xác nhận 6 số. Báo cáo sẽ được lưu và gắn với email đó. Sau này vào mục Báo cáo của tôi để xem lại, tải lại, chỉnh sửa tiếp hoặc xóa báo cáo."),
  },
  {
    title: msg("Làm báo cáo mới"),
    description:
      msg("Sau khi xuất báo cáo, bấm Làm báo cáo mới ở khung Tiến độ để xóa toàn bộ nội dung đang nhập và bắt đầu lại từ đầu. Báo cáo đã gắn với email vẫn còn trong mục Báo cáo của tôi."),
  },
];
