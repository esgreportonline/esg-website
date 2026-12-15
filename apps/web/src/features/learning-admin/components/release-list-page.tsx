"use client";

import { FileUp, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";

import { Button, Field, IconButton, Input, Modal } from "@/components/ui";
import { Badge } from "@/features/backoffice/components/badge";
import { ConfirmDialog } from "@/features/backoffice/components/confirm-dialog";
import { DataTable } from "@/features/backoffice/components/data-table";
import { PageHeader } from "@/features/backoffice/components/page-header";
import { LoadError, Loading, Notice } from "@/features/backoffice/components/states";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendForm, sendJson } from "@/features/backoffice/lib/api";
import { formatDateTime } from "@/features/backoffice/lib/dates";
import { useResource } from "@/features/backoffice/lib/use-resource";

import {
  RELEASE_STATUS_LABELS,
  RELEASE_STATUS_TONES,
  type ImportOutcome,
  type ReleaseSummary,
} from "../types";
import { IssueList } from "./issue-list";

const MAX_BYTES = 5 * 1024 * 1024;

function ImportDialog({
  hasDraft,
  onClose,
  onImported,
}: {
  hasDraft: boolean;
  onClose: () => void;
  onImported: (id: string) => void;
}) {
  const notify = useNotify();
  const [file, setFile] = useState<File | null>(null);
  const [version, setVersion] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<ImportOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tooLarge = file !== null && file.size > MAX_BYTES;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (file === null || busy || tooLarge) {
      return;
    }
    const form = new FormData();
    form.set("file", file);
    if (version.trim() !== "") {
      form.set("version", version.trim());
    }
    if (note.trim() !== "") {
      form.set("note", note.trim());
    }
    setError(null);
    setBusy(true);
    try {
      const outcome = await sendForm<ImportOutcome>("/admin/learning/releases/import", form);
      setResult(outcome);
      if (outcome.ok && outcome.releaseId !== null) {
        notify(`Đã nhập ${outcome.counts.questions} câu và ${outcome.counts.assets} học liệu vào bản nháp.`);
        onImported(outcome.releaseId);
        return;
      }
    } catch (caught) {
      setError(errorMessage(caught, "Không đọc được file. Hãy chọn lại."));
    }
    setBusy(false);
  }

  return (
    <Modal title="Nhập nội dung học từ Excel" onClose={onClose} dismissible={!busy}>
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        <p className="text-sm text-muted">
          Dùng đúng file ngân hàng câu hỏi 5 Level (các tab LEVEL_1 đến LEVEL_5, HOC_LIEU, CAU_HINH).
          Thêm cột “Nhóm năng lực” vào các tab LEVEL nếu đã có bản gán. File chỉ được nhập khi không còn lỗi.
          {hasDraft ? (
            <strong className="mt-1 block">
              Đã có bản nháp: nhập file mới sẽ thay bản nháp đó, học liệu đã tải được giữ lại theo mã.
            </strong>
          ) : null}
        </p>
        <Field label="File Excel (.xlsx)" htmlFor="learning-file" required>
          <input
            id="learning-file"
            type="file"
            accept=".xlsx"
            className="block w-full text-sm"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setResult(null);
            }}
          />
        </Field>
        {tooLarge ? (
          <p role="alert" className="text-xs text-danger-600">
            File lớn hơn 5 MB.
          </p>
        ) : null}
        <Field label="Tên phiên bản" htmlFor="learning-version" hint="Bỏ trống để tự đặt theo ngày.">
          <Input id="learning-version" value={version} maxLength={40} onChange={(event) => setVersion(event.target.value)} />
        </Field>
        <Field label="Ghi chú" htmlFor="learning-note">
          <Input id="learning-note" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        ) : null}
        {result ? <IssueList issues={result.issues} /> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Đóng
          </Button>
          <Button type="submit" loading={busy} disabled={file === null || tooLarge}>
            Nhập vào bản nháp
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ReleaseListPage() {
  const router = useRouter();
  const notify = useNotify();
  const resource = useResource<{ releases: ReleaseSummary[] }>("/admin/learning/releases");
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState<ReleaseSummary | null>(null);
  const releases = resource.data?.releases ?? [];

  async function remove(release: ReleaseSummary) {
    await sendJson("DELETE", `/admin/learning/releases/${release.id}`);
    setRemoving(null);
    notify(`Đã xóa bản nháp ${release.version}.`);
    resource.reload();
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Học và chứng nhận"
        description="Nhập nội dung học từ Excel, tải ảnh và video, kiểm tra rồi xuất bản. Lượt học và thi cũ giữ phiên bản đã dùng."
        actions={
          <Button leadingIcon={<FileUp aria-hidden className="size-4" />} onClick={() => setImporting(true)}>
            Nhập từ Excel
          </Button>
        }
      />
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.loading && !resource.data ? <Loading rows={3} /> : null}
      {resource.data && releases.length === 0 ? (
        <Notice>Chưa có nội dung học nào. Bấm “Nhập từ Excel” và chọn file ngân hàng câu hỏi 5 Level.</Notice>
      ) : null}
      {releases.length > 0 ? (
        <DataTable
          label="Các phiên bản nội dung học"
          rows={releases}
          rowKey={(release) => release.id}
          busy={resource.loading}
          empty=""
          minWidth="min-w-180"
          columns={[
            {
              header: "Phiên bản",
              cell: (release) => (
                <>
                  <Link href={`/quan-tri/hoc-tap/${release.id}`} className="font-semibold text-primary-700 hover:underline">
                    {release.version}
                  </Link>
                  {release.note ? <div className="max-w-80 break-words text-xs text-muted">{release.note}</div> : null}
                </>
              ),
            },
            {
              header: "Trạng thái",
              cell: (release) => (
                <Badge tone={RELEASE_STATUS_TONES[release.status]}>{RELEASE_STATUS_LABELS[release.status]}</Badge>
              ),
            },
            { header: "Nội dung gốc", cell: (release) => release.contentVersion ?? "" },
            { header: "Câu hỏi", cell: (release) => release.questionCount },
            { header: "Học liệu", cell: (release) => release.assetCount },
            { header: "Tạo lúc", cell: (release) => formatDateTime(release.createdAt) },
            {
              header: <span className="sr-only">Thao tác</span>,
              cell: (release) => (
                <div className="flex justify-end gap-1">
                  <Link
                    href={`/quan-tri/hoc-tap/${release.id}`}
                    className="inline-flex min-h-8 items-center rounded-control border border-border px-3 text-[0.8125rem] font-medium hover:bg-surface-muted"
                  >
                    {release.status === "draft" ? "Sửa" : "Xem"}
                  </Link>
                  <IconButton
                    label={release.status === "draft" ? `Xóa bản nháp ${release.version}` : "Chỉ xóa được bản nháp"}
                    tone="danger"
                    disabled={release.status !== "draft"}
                    onClick={() => setRemoving(release)}
                  >
                    <Trash2 aria-hidden className="size-4" />
                  </IconButton>
                </div>
              ),
            },
          ]}
        />
      ) : null}
      {importing ? (
        <ImportDialog
          hasDraft={releases.some((release) => release.status === "draft")}
          onClose={() => setImporting(false)}
          onImported={(id) => router.push(`/quan-tri/hoc-tap/${id}`)}
        />
      ) : null}
      {removing ? (
        <ConfirmDialog
          title="Xóa bản nháp?"
          confirmLabel="Xóa bản nháp"
          busyLabel="Đang xóa..."
          onConfirm={() => remove(removing)}
          onCancel={() => setRemoving(null)}
        >
          Bản nháp {removing.version} và các tệp học liệu chỉ thuộc bản này sẽ bị xóa.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
