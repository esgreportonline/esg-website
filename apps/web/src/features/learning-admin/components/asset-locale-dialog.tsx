"use client";

import { Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";

import { Button, IconButton, Modal } from "@/components/ui";
import { Badge } from "@/features/backoffice/components/badge";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendForm, sendJson } from "@/features/backoffice/lib/api";

import { readDuration } from "../lib/read-duration";
import type { AssetLocale, ReleaseAsset } from "../types";

const LOCALES: { value: AssetLocale; label: string }[] = [
  { value: "en", label: "Tiếng Anh" },
  { value: "fr", label: "Tiếng Pháp" },
  { value: "zh", label: "Tiếng Trung" },
];

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function LocaleRow({
  releaseId,
  asset,
  locale,
  label,
  editable,
  onChanged,
}: {
  releaseId: string;
  asset: ReleaseAsset;
  locale: AssetLocale;
  label: string;
  editable: boolean;
  onChanged: () => void;
}) {
  const notify = useNotify();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const current = asset.localeFiles.find((item) => item.locale === locale);
  const path = `/admin/learning/releases/${releaseId}/assets/${asset.code}/file/${locale}`;

  async function pick(file: File | undefined) {
    if (file === undefined) {
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      if (asset.kind === "video") {
        form.set("durationSeconds", String(await readDuration(file)));
      }
      await sendForm(path, form);
      notify(`Đã tải tệp ${label.toLowerCase()} cho ${asset.code}.`);
      onChanged();
    } catch (caught) {
      notify(errorMessage(caught, "Không tải được tệp."), "error");
    }
    setBusy(false);
    if (input.current) {
      input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await sendJson("DELETE", path);
      notify(`Đã xóa tệp ${label.toLowerCase()} của ${asset.code}. Học viên chọn ngôn ngữ này sẽ dùng tệp chung.`);
      onChanged();
    } catch (caught) {
      notify(errorMessage(caught, "Không xóa được tệp."), "error");
    }
    setBusy(false);
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-border p-3">
      <div className="min-w-0">
        <p className="font-semibold">{label}</p>
        {current ? (
          <Badge tone="green">
            Tệp riêng · {formatSize(current.size)}
            {asset.kind === "video" ? ` · ${current.durationSeconds} giây` : ""}
          </Badge>
        ) : (
          <span className="text-sm text-muted">Đang dùng tệp chung</span>
        )}
      </div>
      {editable ? (
        <div className="flex items-center gap-1">
          <input
            ref={input}
            type="file"
            hidden
            accept={asset.kind === "video" ? "video/mp4,video/webm" : "image/png,image/jpeg,image/webp"}
            aria-label={`Chọn tệp ${label.toLowerCase()} cho ${asset.code}`}
            onChange={(event) => void pick(event.target.files?.[0])}
          />
          <Button
            variant="secondary"
            size="sm"
            loading={busy}
            leadingIcon={<Upload aria-hidden className="size-4" />}
            onClick={() => input.current?.click()}
          >
            {current ? "Thay tệp" : "Tải tệp riêng"}
          </Button>
          {current ? (
            <IconButton label={`Xóa tệp ${label.toLowerCase()} của ${asset.code}`} tone="danger" onClick={() => void remove()}>
              <Trash2 aria-hidden className="size-4" />
            </IconButton>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function AssetLocaleDialog({
  releaseId,
  asset,
  editable,
  onChanged,
  onClose,
}: {
  releaseId: string;
  asset: ReleaseAsset;
  editable: boolean;
  onChanged: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title={`Tệp theo ngôn ngữ · ${asset.code}`} size="md" onClose={onClose}>
      <div className="space-y-3">
        <p className="rounded-card border border-border bg-surface-muted p-3 text-sm text-muted">
          Mặc định mọi ngôn ngữ dùng tệp chung của học liệu. Tải tệp riêng cho một ngôn ngữ khi hình hoặc video có chữ cần đổi
          (ví dụ ảnh chụp màn hình bằng tiếng Anh). Học viên chọn ngôn ngữ nào sẽ thấy tệp của ngôn ngữ đó; ngôn ngữ chưa có tệp riêng
          và tiếng Việt dùng tệp chung.
          {asset.kind === "video"
            ? " Video riêng nên có cùng nội dung và độ dài tương đương: hệ thống tính thời lượng xem theo độ dài của chính tệp học viên đang xem."
            : ""}
        </p>
        <ul className="space-y-2">
          {LOCALES.map((item) => (
            <LocaleRow
              key={item.value}
              releaseId={releaseId}
              asset={asset}
              locale={item.value}
              label={item.label}
              editable={editable}
              onChanged={onChanged}
            />
          ))}
        </ul>
        {!asset.hasFile ? (
          <p className="text-sm text-danger-600">Học liệu này chưa có tệp chung. Hãy tải tệp chung trước để ngôn ngữ khác và tiếng Việt có tệp dùng.</p>
        ) : null}
        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </Modal>
  );
}
