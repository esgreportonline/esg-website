"use client";

import type { PressInput } from "@esg/shared";
import { RETENTION } from "@esg/shared";

import { Card } from "@/components/ui";
import { PageHeader } from "@/features/backoffice/components/page-header";
import { LoadError, Loading } from "@/features/backoffice/components/states";
import { formatDateTime } from "@/features/backoffice/lib/dates";
import { useResource } from "@/features/backoffice/lib/use-resource";

import { PressEditor } from "./press-editor";

interface Payload {
  config: PressInput;
  updatedAt: string | null;
}

export function PressAdminPage() {
  const resource = useResource<Payload>("/admin/press");
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader
        title="Báo chí và truyền hình"
        description={
          <>
            Video phỏng vấn, phóng sự và các bài báo bên ngoài viết về ESG Report Online, hiện ở tab Báo chí và Truyền hình
            của trang Về ESG Report Online.
            {resource.data?.updatedAt ? ` Lưu lần cuối ${formatDateTime(resource.data.updatedAt)}.` : ""}
          </>
        }
      />
      <Card className="space-y-2 p-4 text-sm">
        <p className="font-semibold">Cách dùng</p>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>
            Có hai loại mục: <strong>Video</strong> và <strong>Bài báo ngoài</strong>. Video đầu tiên trong danh sách là
            video nổi bật (khung lớn bên trái); các bài báo hiện ở danh sách &quot;Bài viết về nền tảng&quot; bên phải; các
            video còn lại hiện bên dưới.
          </li>
          <li>
            Với video, chọn <strong>Dán link</strong> rồi dán thẳng link xem video (YouTube, Vimeo hoặc Facebook), không cần
            lấy mã nhúng. Hoặc chọn <strong>Tải video lên</strong> (MP4 hoặc WEBM, tối đa 50 MB).
          </li>
          <li>Bấm mũi tên lên, xuống để đổi thứ tự. Thứ tự ở đây là thứ tự trên website.</li>
          <li>
            Tiêu đề và mô tả chỉ cần nhập tiếng Việt, bản dịch ở mục Bản dịch. Nếu chưa có mục nào, tab vẫn hiện nhưng báo
            nội dung đang được cập nhật.
          </li>
          <li>
            Mọi thay đổi chỉ lên website sau khi bấm <strong>Lưu</strong> (có thể chậm khoảng 1 phút). Video tải lên mà chưa
            lưu bị xóa sau {RETENTION.unusedFileHours} giờ.
          </li>
        </ul>
      </Card>
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.data ? (
        <PressEditor initial={resource.data.config} onSaved={resource.replace} />
      ) : resource.loading ? (
        <Loading rows={4} />
      ) : null}
    </div>
  );
}
