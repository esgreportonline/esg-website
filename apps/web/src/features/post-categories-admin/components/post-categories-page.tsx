"use client";

import type { PostCategoriesBySection } from "@esg/shared";

import { Card } from "@/components/ui";
import { PageHeader } from "@/features/backoffice/components/page-header";
import { LoadError, Loading } from "@/features/backoffice/components/states";
import { useResource } from "@/features/backoffice/lib/use-resource";

import { PostCategoriesEditor } from "./post-categories-editor";

export function PostCategoriesPage() {
  const resource = useResource<PostCategoriesBySection>("/admin/post-categories");
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader
        title="Chuyên mục bài viết"
        description="Thêm, đổi tên, sắp xếp hoặc xóa chuyên mục của mục Thành tựu và mục Tin tức. Chuyên mục hiện ở bộ lọc trên website và trong form bài viết."
      />
      <Card className="space-y-2 p-4 text-sm">
        <p className="font-semibold">Cách dùng</p>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>
            Thứ tự ở đây là thứ tự các nút lọc trên website. Bấm mũi tên lên, xuống để đổi thứ tự.
          </li>
          <li>
            Đổi tên chuyên mục sẽ đổi tên ở tất cả bài thuộc chuyên mục đó; bài không bị mất hay đổi chuyên mục. Tên chỉ cần
            nhập tiếng Việt, bản dịch ở mục Bản dịch.
          </li>
          <li>
            Chuyên mục đang có bài viết chỉ xóa được khi bạn chọn một chuyên mục khác cùng mục để chuyển các bài sang.
            Chuyên mục chưa có bài thì xóa ngay.
          </li>
          <li>Mỗi mục cần ít nhất một chuyên mục. Thay đổi chỉ có hiệu lực sau khi bấm Lưu (website có thể chậm khoảng 1 phút).</li>
        </ul>
      </Card>
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.data ? (
        <PostCategoriesEditor initial={resource.data} onSaved={resource.replace} />
      ) : resource.loading ? (
        <Loading rows={4} />
      ) : null}
    </div>
  );
}
