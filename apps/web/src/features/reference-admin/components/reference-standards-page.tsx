"use client";

import type { ReferenceStandardsInput } from "@esg/shared";

import { PageHeader } from "@/features/backoffice/components/page-header";
import { LoadError, Loading } from "@/features/backoffice/components/states";
import { formatDateTime } from "@/features/backoffice/lib/dates";
import { useResource } from "@/features/backoffice/lib/use-resource";

import { ReferenceStandardsEditor } from "./reference-standards-editor";

interface Payload {
  config: ReferenceStandardsInput;
  updatedAt: string | null;
}

export function ReferenceStandardsPage() {
  const resource = useResource<Payload>("/admin/reference-standards");
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader
        title="Chuẩn tham chiếu"
        description={
          <>
            Logo và thông tin các chuẩn hiển thị ở trang Tạo báo cáo: dòng dưới phần giới thiệu, dải &quot;Chuẩn &amp;
            khung tham chiếu ESG&quot; và các khung theo từng nhóm Môi trường, Xã hội, Quản trị.
            {resource.data?.updatedAt ? ` Lưu lần cuối ${formatDateTime(resource.data.updatedAt)}.` : ""}
          </>
        }
      />
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.data ? (
        <ReferenceStandardsEditor initial={resource.data.config} onSaved={resource.replace} />
      ) : resource.loading ? (
        <Loading rows={4} />
      ) : null}
    </div>
  );
}
