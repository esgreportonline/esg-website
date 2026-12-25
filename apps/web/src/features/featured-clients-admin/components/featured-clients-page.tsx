"use client";

import type { FeaturedClientsInput } from "@esg/shared";
import { RETENTION } from "@esg/shared";

import { Card } from "@/components/ui";
import { PageHeader } from "@/features/backoffice/components/page-header";
import { LoadError, Loading } from "@/features/backoffice/components/states";
import { formatDateTime } from "@/features/backoffice/lib/dates";
import { useResource } from "@/features/backoffice/lib/use-resource";

import { FeaturedClientsEditor } from "./featured-clients-editor";

interface Payload {
  config: FeaturedClientsInput;
  updatedAt: string | null;
}

export function FeaturedClientsPage() {
  const resource = useResource<Payload>("/admin/featured-clients");
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader
        title="Khách hàng và đối tác"
        description={
          <>
            Logo khách hàng và đối tác tiêu biểu hiện ở đầu trang Về ESG Report Online (trên cả ba tab Thành tựu, Báo chí và
            Truyền hình, Tin tức).
            {resource.data?.updatedAt ? ` Lưu lần cuối ${formatDateTime(resource.data.updatedAt)}.` : ""}
          </>
        }
      />
      <Card className="space-y-2 p-4 text-sm">
        <p className="font-semibold">Cách dùng</p>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>
            Ở khung Giao diện trên trang web, chọn &quot;Chia tab theo ngành nghề&quot; khi đã có nhiều logo, hoặc &quot;Hiện
            tất cả logo&quot; khi còn ít logo (website hiện mọi logo cùng lúc, không chia tab). Trang này luôn quản lý logo
            theo tab ngành nghề.
          </li>
          <li>
            Mỗi tab là một ngành nghề. Bấm mũi tên lên, xuống để đổi thứ tự tab và logo: thứ tự ở đây chính là thứ tự trên
            website (tab từ trái sang phải, logo từ trái sang phải rồi xuống hàng).
          </li>
          <li>
            Không giới hạn số tab và số logo. Tab chưa có logo sẽ tự ẩn; không có tab nào thì cả khối ẩn khỏi website.
          </li>
          <li>
            Tên tab nên ngắn (tối đa 60 ký tự, gợi ý dưới 30 ký tự để khỏi phải cuộn ngang) và chỉ cần nhập tiếng Việt: tên
            tab được dịch sang tiếng Anh, Pháp, Trung ở mục Bản dịch. Tiêu đề khối đã có sẵn trong 4 ngôn ngữ.
          </li>
          <li>
            Ảnh logo: PNG, JPG hoặc WEBP, tối đa 3 MB. Khuyến nghị ảnh ngang tỉ lệ 2:1 (ví dụ 600 × 300 px, rộng tối thiểu
            300 px), cắt sát viền logo, nền trong suốt hoặc trắng. Logo hiện trong ô có kích thước cố định, tự co vừa ô, không
            bị cắt hay méo; ảnh vuông hoặc quá dài sẽ hiện nhỏ hơn.
          </li>
          <li>
            Tên đơn vị chỉ dùng làm chữ mô tả ảnh (cho người dùng trình đọc màn hình và khi ảnh không tải được), không hiện
            trên website. Chỉ cần giữ tên khác nhau để dễ phân biệt.
          </li>
          <li>
            Mọi thay đổi chỉ lên website sau khi bấm <strong>Lưu</strong> (có thể chậm khoảng 1 phút do bộ nhớ đệm). Logo
            tải lên mà chưa lưu bị xóa sau {RETENTION.unusedFileHours} giờ.
          </li>
        </ul>
      </Card>
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.data ? (
        <FeaturedClientsEditor initial={resource.data.config} onSaved={resource.replace} />
      ) : resource.loading ? (
        <Loading rows={4} />
      ) : null}
    </div>
  );
}
