"use client";

import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Button } from "@/components/ui";
import { Badge } from "@/features/backoffice/components/badge";
import { ConfirmDialog } from "@/features/backoffice/components/confirm-dialog";
import { DataTable } from "@/features/backoffice/components/data-table";
import { PageHeader } from "@/features/backoffice/components/page-header";
import { LoadError, Loading } from "@/features/backoffice/components/states";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendForm, sendJson } from "@/features/backoffice/lib/api";
import { useResource } from "@/features/backoffice/lib/use-resource";

import {
  RELEASE_STATUS_LABELS,
  RELEASE_STATUS_TONES,
  type ReleaseDetail,
} from "../types";
import { IssueList } from "./issue-list";

type DetailAsset = ReleaseDetail["assets"][number];

const APPROVAL_LABELS: Readonly<Record<string, string>> = {
  pending: "Chờ duyệt",
  changes: "Cần sửa",
  approved: "Đã duyệt",
  rejected: "Từ chối",
};

function formatSize(bytes: number | null): string {
  if (bytes === null) {
    return "";
  }
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function UploadButton({
  asset,
  releaseId,
  disabled,
  onDone,
}: {
  asset: DetailAsset;
  releaseId: string;
  disabled: boolean;
  onDone: () => void;
}) {
  const notify = useNotify();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (file === undefined) {
      return;
    }
    const form = new FormData();
    form.set("file", file);
    setBusy(true);
    try {
      await sendForm(`/admin/learning/releases/${releaseId}/assets/${asset.code}/file`, form);
      notify(`Đã tải tệp cho ${asset.code}.`);
      onDone();
    } catch (caught) {
      notify(errorMessage(caught, "Không tải được tệp."), "error");
    }
    setBusy(false);
    if (input.current) {
      input.current.value = "";
    }
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept={asset.kind === "video" ? "video/mp4,video/webm" : "image/png,image/jpeg,image/webp"}
        aria-label={`Chọn tệp cho ${asset.code}`}
        onChange={(event) => void pick(event.target.files?.[0])}
      />
      <Button
        variant="secondary"
        size="sm"
        loading={busy}
        disabled={disabled}
        leadingIcon={<Upload aria-hidden className="size-4" />}
        onClick={() => input.current?.click()}
      >
        {asset.hasFile ? "Thay tệp" : "Tải tệp"}
      </Button>
    </>
  );
}

export function ReleaseDetailPage({ id }: { id: string }) {
  const router = useRouter();
  const notify = useNotify();
  const resource = useResource<ReleaseDetail>(`/admin/learning/releases/${id}`);
  const [publishing, setPublishing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const detail = resource.data;
  const isDraft = detail?.release.status === "draft";
  const blocked = (detail?.issues ?? []).some((issue) => issue.severity === "error");

  async function publish() {
    await sendJson("POST", `/admin/learning/releases/${id}/publish`);
    setPublishing(false);
    notify("Đã xuất bản. Học viên thấy nội dung mới ngay.");
    resource.reload();
  }

  async function remove() {
    await sendJson("DELETE", `/admin/learning/releases/${id}`);
    notify("Đã xóa bản nháp.");
    router.push("/quan-tri/hoc-tap");
  }

  return (
    <div className="space-y-4">
      <PageHeader
        back={{ href: "/quan-tri/hoc-tap", label: "Các phiên bản" }}
        title={detail ? `Nội dung học ${detail.release.version}` : "Nội dung học"}
        description={
          detail ? (
            <Badge tone={RELEASE_STATUS_TONES[detail.release.status]}>
              {RELEASE_STATUS_LABELS[detail.release.status]}
            </Badge>
          ) : null
        }
        actions={
          isDraft ? (
            <>
              <Button variant="secondary" onClick={() => setRemoving(true)}>
                Xóa bản nháp
              </Button>
              <Button disabled={blocked} onClick={() => setPublishing(true)}>
                Xuất bản
              </Button>
            </>
          ) : null
        }
      />
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.loading && !detail ? <Loading rows={4} /> : null}
      {detail ? (
        <>
          {detail.allowPending ? (
            <p className="rounded-card border border-[#ecd9ac] bg-warning-50 p-3 text-sm">
              Môi trường thử: được dùng câu “Chờ duyệt” và thiếu nhóm năng lực. Production không cho phép.
            </p>
          ) : null}
          <IssueList issues={detail.issues} />
          <DataTable
            label="Câu hỏi theo cấp"
            rows={detail.levels}
            rowKey={(row) => String(row.level)}
            empty=""
            minWidth="min-w-160"
            columns={[
              { header: "Cấp", cell: (row) => `Level ${row.level}` },
              { header: "Tổng", cell: (row) => row.total },
              { header: "ESG", cell: (row) => row.esg },
              { header: "Nền tảng", cell: (row) => row.platform },
              { header: "Đã duyệt", cell: (row) => `${row.approved}/${row.total}` },
              { header: "Thiếu nhóm năng lực", cell: (row) => row.withoutDomain },
            ]}
          />
          <h2 className="text-lg text-primary-800">Học liệu</h2>
          <DataTable
            label="Học liệu"
            rows={detail.assets}
            rowKey={(row) => row.code}
            empty=""
            minWidth="min-w-200"
            columns={[
              {
                header: "Mã",
                cell: (row) => (
                  <>
                    <span className="font-semibold">{row.code}</span>
                    {row.mandatory ? <div className="text-xs text-primary-700">Bắt buộc</div> : null}
                  </>
                ),
              },
              { header: "Tên", cell: (row) => row.title },
              { header: "Loại", cell: (row) => (row.kind === "video" ? `Video ${row.durationSeconds} giây` : "Ảnh") },
              { header: "Duyệt", cell: (row) => APPROVAL_LABELS[row.approval] ?? row.approval },
              {
                header: "Tệp",
                cell: (row) =>
                  row.hasFile ? (
                    <Badge tone="green">
                      {row.mime} {formatSize(row.size)}
                    </Badge>
                  ) : (
                    <Badge tone="red">Chưa có</Badge>
                  ),
              },
              {
                header: <span className="sr-only">Thao tác</span>,
                cell: (row) => (
                  <div className="flex justify-end">
                    <UploadButton asset={row} releaseId={id} disabled={!isDraft} onDone={resource.reload} />
                  </div>
                ),
              },
            ]}
          />
        </>
      ) : null}
      {publishing ? (
        <ConfirmDialog
          title="Xuất bản nội dung học?"
          confirmLabel="Xuất bản"
          busyLabel="Đang xuất bản..."
          tone="primary"
          onConfirm={publish}
          onCancel={() => setPublishing(false)}
        >
          Bản này sẽ thay bản đang dùng. Tiến độ xem/đọc của học viên được giữ nếu học liệu không đổi.
        </ConfirmDialog>
      ) : null}
      {removing ? (
        <ConfirmDialog
          title="Xóa bản nháp?"
          confirmLabel="Xóa bản nháp"
          busyLabel="Đang xóa..."
          onConfirm={remove}
          onCancel={() => setRemoving(false)}
        >
          Bản nháp và các tệp học liệu chỉ thuộc bản này sẽ bị xóa.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
