"use client";

import { Globe, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import type { FormEvent } from "react";

import { Button, Field, IconButton, Input, Modal, Select, Switch, Textarea } from "@/components/ui";
import { Badge } from "@/features/backoffice/components/badge";
import { ConfirmDialog } from "@/features/backoffice/components/confirm-dialog";
import { DataTable } from "@/features/backoffice/components/data-table";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendForm, sendJson } from "@/features/backoffice/lib/api";

import { APPROVAL_LABELS, APPROVAL_TONES, options, type Approval, type ReleaseAsset } from "../types";
import { AssetLocaleDialog } from "./asset-locale-dialog";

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
  asset: ReleaseAsset;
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

type AssetEditor = { kind: "create" } | { kind: "edit"; asset: ReleaseAsset };

function AssetDialog({
  releaseId,
  editor,
  onClose,
  onSaved,
}: {
  releaseId: string;
  editor: AssetEditor;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const asset = editor.kind === "edit" ? editor.asset : null;
  const [code, setCode] = useState(asset?.code ?? "");
  const [kind, setKind] = useState<"image" | "video">(asset?.kind ?? "image");
  const [title, setTitle] = useState(asset?.title ?? "");
  const [description, setDescription] = useState(asset?.description ?? "");
  const [duration, setDuration] = useState(String(asset?.durationSeconds ?? 0));
  const [approval, setApproval] = useState<Approval>(asset?.approval ?? "pending");
  const [mandatory, setMandatory] = useState(asset?.mandatoryPlatform ?? false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const seconds = Number(duration);
    if (title.trim() === "") {
      setError("Hãy nhập tên học liệu.");
      return;
    }
    if (kind === "video" && (!Number.isInteger(seconds) || seconds <= 0)) {
      setError("Video phải có thời lượng giây là số nguyên lớn hơn 0.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const body = {
        title: title.trim(),
        description: description.trim(),
        durationSeconds: kind === "video" ? seconds : 0,
        approval,
        mandatoryPlatform: mandatory,
      };
      if (asset === null) {
        await sendJson("POST", `/admin/learning/releases/${releaseId}/assets`, { ...body, code: code.trim(), kind });
        notify(`Đã thêm học liệu ${code.trim()}.`);
      } else {
        await sendJson("PATCH", `/admin/learning/releases/${releaseId}/assets/${asset.code}`, body);
        notify(`Đã lưu ${asset.code}.`);
      }
      onSaved();
    } catch (caught) {
      setError(errorMessage(caught, "Không lưu được học liệu."));
      setBusy(false);
    }
  }

  return (
    <Modal title={asset === null ? "Thêm học liệu" : `Sửa ${asset.code}`} size="sm" onClose={onClose} dismissible={!busy}>
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        {asset === null ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Loại" htmlFor="a-kind">
              <Select
                id="a-kind"
                value={kind}
                placeholder="Chọn loại"
                options={[
                  { value: "image", label: "Ảnh" },
                  { value: "video", label: "Video" },
                ]}
                onChange={(event) => setKind(event.target.value as "image" | "video")}
              />
            </Field>
            <Field label="Mã học liệu" htmlFor="a-code" required hint={kind === "video" ? "Bắt đầu bằng VID-" : "Bắt đầu bằng IMG-"}>
              <Input id="a-code" value={code} maxLength={40} onChange={(event) => setCode(event.target.value.toUpperCase())} />
            </Field>
          </div>
        ) : null}
        <Field label="Tên học liệu" htmlFor="a-title" required>
          <Input id="a-title" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Mô tả cho người không xem được hình (không bắt buộc)" htmlFor="a-description" hint="Với ảnh: viết 1–2 câu tả những gì ảnh thể hiện. Trình đọc màn hình sẽ đọc đoạn này cho người khiếm thị. Với video: dán lời thoại để lưu trữ. Để trống vẫn được.">
          <Textarea id="a-description" value={description} maxLength={2000} onChange={(event) => setDescription(event.target.value)} />
        </Field>
        {kind === "video" ? (
          <Field label="Thời lượng (giây)" htmlFor="a-duration">
            <Input id="a-duration" type="number" min={1} value={duration} onChange={(event) => setDuration(event.target.value)} />
          </Field>
        ) : null}
        <Field label="Trạng thái duyệt" htmlFor="a-approval">
          <Select
            id="a-approval"
            value={approval}
            placeholder="Chọn trạng thái"
            options={options(APPROVAL_LABELS)}
            onChange={(event) => setApproval(event.target.value as Approval)}
          />
        </Field>
        <Switch
          id="a-mandatory"
          checked={mandatory}
          onChange={setMandatory}
          label={kind === "video" ? "Video bắt buộc xem trước khi thi" : "Học liệu nền tảng bắt buộc"}
          description={kind === "video" ? "Áp dụng cho mọi cấp." : undefined}
        />
        {error ? (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" loading={busy}>
            Lưu
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ReleaseAssetsTab({
  releaseId,
  editable,
  assets,
  onChanged,
}: {
  releaseId: string;
  editable: boolean;
  assets: readonly ReleaseAsset[];
  onChanged: () => void;
}) {
  const notify = useNotify();
  const [editor, setEditor] = useState<AssetEditor | null>(null);
  const [removing, setRemoving] = useState<ReleaseAsset | null>(null);
  const [localeCode, setLocaleCode] = useState<string | null>(null);
  const localeAsset = assets.find((item) => item.code === localeCode) ?? null;

  async function remove(asset: ReleaseAsset) {
    await sendJson("DELETE", `/admin/learning/releases/${releaseId}/assets/${asset.code}`);
    setRemoving(null);
    notify(`Đã xóa học liệu ${asset.code}.`);
    onChanged();
  }

  return (
    <div className="space-y-3">
      <p className="rounded-card border border-border bg-surface-muted p-3 text-sm text-muted">
        Hình hoặc video có chữ cần đổi theo ngôn ngữ thì bấm biểu tượng quả địa cầu ở cuối dòng để tải tệp riêng cho Anh, Pháp, Trung; chưa tải thì mọi ngôn ngữ dùng tệp chung. Học liệu của mỗi cấp được tính tự động từ câu hỏi của cấp đó, cộng thêm các video bắt buộc chung cho mọi cấp. Muốn học liệu xuất hiện ở một cấp, hãy chọn nó trong câu hỏi của cấp đó (mục “Video phải xem trước khi thi”, hoặc bật “Học viên phải học xong học liệu của câu này trước khi được thi”). Cột “Dùng ở cấp nào” cho biết kết quả hiện tại.
      </p>
      {editable ? (
        <div className="flex justify-end">
          <Button leadingIcon={<Plus aria-hidden className="size-4" />} onClick={() => setEditor({ kind: "create" })}>
            Thêm học liệu
          </Button>
        </div>
      ) : null}
      <DataTable
        label="Học liệu"
        rows={assets}
        rowKey={(row) => row.code}
        empty="Chưa có học liệu."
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
          {
            header: "Dùng ở cấp nào",
            cell: (row) =>
              row.studyLevels.length === 5 ? (
                <Badge tone="green">Mọi cấp</Badge>
              ) : row.studyLevels.length > 0 ? (
                <Badge tone="green">{`Phải học ở Level ${row.studyLevels.join(", ")}`}</Badge>
              ) : row.questionCount > 0 ? (
                <span className="text-sm text-muted">Chỉ hiện trong câu hỏi khi thi</span>
              ) : (
                <Badge tone="amber">Chưa có câu nào dùng</Badge>
              ),
          },
          { header: "Loại", cell: (row) => (row.kind === "video" ? `Video ${row.durationSeconds} giây` : "Ảnh") },
          {
            header: "Duyệt",
            cell: (row) => <Badge tone={APPROVAL_TONES[row.approval]}>{APPROVAL_LABELS[row.approval]}</Badge>,
          },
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
            header: "Theo ngôn ngữ",
            cell: (row) =>
              row.localeFiles.length === 0 ? (
                <span className="text-sm text-muted">Dùng chung</span>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {row.localeFiles.map((item) => (
                    <Badge key={item.locale} tone="green">
                      {item.locale.toUpperCase()}
                    </Badge>
                  ))}
                </div>
              ),
          },
          {
            header: <span className="sr-only">Thao tác</span>,
            cell: (row) => (
              <div className="flex items-center justify-end gap-1">
                <UploadButton asset={row} releaseId={releaseId} disabled={!editable} onDone={onChanged} />
                <IconButton label={`Tệp theo ngôn ngữ của ${row.code}`} onClick={() => setLocaleCode(row.code)}>
                  <Globe aria-hidden className="size-4" />
                </IconButton>
                {editable ? (
                  <>
                    <IconButton label={`Sửa ${row.code}`} onClick={() => setEditor({ kind: "edit", asset: row })}>
                      <Pencil aria-hidden className="size-4" />
                    </IconButton>
                    <IconButton label={`Xóa ${row.code}`} tone="danger" onClick={() => setRemoving(row)}>
                      <Trash2 aria-hidden className="size-4" />
                    </IconButton>
                  </>
                ) : null}
              </div>
            ),
          },
        ]}
      />
      {editor ? (
        <AssetDialog
          key={editor.kind === "edit" ? editor.asset.code : "new"}
          releaseId={releaseId}
          editor={editor}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            onChanged();
          }}
        />
      ) : null}
      {localeAsset ? (
        <AssetLocaleDialog
          releaseId={releaseId}
          asset={localeAsset}
          editable={editable}
          onChanged={onChanged}
          onClose={() => setLocaleCode(null)}
        />
      ) : null}
      {removing ? (
        <ConfirmDialog
          title={`Xóa học liệu ${removing.code}?`}
          confirmLabel="Xóa học liệu"
          busyLabel="Đang xóa..."
          onConfirm={() => remove(removing)}
          onCancel={() => setRemoving(null)}
        >
          Không xóa được học liệu đang được câu hỏi dùng hoặc đang là video bắt buộc. Tệp chỉ thuộc bản nháp này sẽ bị xóa.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
