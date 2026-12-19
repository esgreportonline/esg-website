"use client";

import type { ReferenceStandard } from "@esg/shared";
import { RETENTION, REFERENCE_MAX_LINKS } from "@esg/shared";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { Button, Card, Field, IconButton, Input, Textarea } from "@/components/ui";
import { uploadImage } from "@/features/about-admin/lib/upload-image";
import { errorMessage } from "@/features/backoffice/lib/api";

interface StandardEditorProps {
  standard: ReferenceStandard;
  index: number;
  total: number;
  onChange: (patch: Partial<ReferenceStandard>) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}

export function StandardEditor({ standard, index, total, onChange, onMove, onRemove }: StandardEditorProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(standard.name === "");
  const prefix = `standard-${standard.id}`;

  async function handleFile(file: File) {
    setError(null);
    setUploading(true);
    try {
      onChange({ logoUrl: await uploadImage(file) });
    } catch (caught) {
      setError(errorMessage(caught, "Không tải được logo. Vui lòng thử lại."));
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  function updateLink(position: number, patch: Partial<{ label: string; url: string }>) {
    onChange({
      links: standard.links.map((link, linkIndex) => (linkIndex === position ? { ...link, ...patch } : link)),
    });
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          {standard.logoUrl ? (
            <img src={standard.logoUrl} alt="" className="h-9 w-14 shrink-0 object-contain" />
          ) : (
            <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded-sm bg-surface-muted text-[0.625rem] text-subtle">
              Chưa có logo
            </span>
          )}
          <span className="truncate text-sm font-semibold">{standard.name || "Chuẩn mới"}</span>
        </button>
        <span className="flex shrink-0">
          <IconButton label="Chuyển lên" disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp aria-hidden className="size-4" />
          </IconButton>
          <IconButton label="Chuyển xuống" disabled={index === total - 1} onClick={() => onMove(1)}>
            <ArrowDown aria-hidden className="size-4" />
          </IconButton>
          <IconButton label="Xóa chuẩn" tone="danger" onClick={onRemove}>
            <Trash2 aria-hidden className="size-4" />
          </IconButton>
        </span>
      </div>

      {open ? (
        <div className="mt-4 space-y-4 border-t border-border pt-4">
          <div className="space-y-2">
            <p className="text-sm font-medium">Logo</p>
            <div className="flex flex-wrap items-center gap-3">
              {standard.logoUrl ? (
                <img src={standard.logoUrl} alt={standard.name} className="max-h-16 max-w-44 rounded-control border border-border bg-white object-contain" />
              ) : null}
              <Button
                variant="secondary"
                size="sm"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                leadingIcon={uploading ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ImagePlus aria-hidden className="size-4" />}
              >
                {standard.logoUrl ? "Đổi logo" : "Tải logo lên"}
              </Button>
              {standard.logoUrl ? (
                <Button variant="ghost" size="sm" onClick={() => onChange({ logoUrl: "" })}>
                  Bỏ logo
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted">
              PNG, JPG hoặc WEBP, tối đa 3 MB. Tỉ lệ khuyến nghị 2:1 (ví dụ 800 × 400 px), tối thiểu rộng 400 px, cắt sát viền logo, nền trắng hoặc trong suốt. Không cần đúng chính xác: logo luôn hiện nguyên vẹn, không bị cắt hay méo, và khung ôm sát ảnh nên không có viền trắng thừa. Ảnh quá vuông hoặc quá dài sẽ hiện nhỏ hơn. Logo chưa lưu tự xóa sau{" "}
              {RETENTION.unusedFileHours} giờ.
            </p>
            {error ? (
              <p role="alert" className="text-xs text-danger-600">
                {error}
              </p>
            ) : null}
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              tabIndex={-1}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  void handleFile(file);
                }
              }}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tên chuẩn (hiện dưới logo)" htmlFor={`${prefix}-name`} required>
              <Input id={`${prefix}-name`} value={standard.name} onChange={(event) => onChange({ name: event.target.value })} placeholder="Ví dụ: GRI Standards" />
            </Field>
            <Field label="Tên đầy đủ (hiện trong khung thông tin và dải 9 logo)" htmlFor={`${prefix}-subtitle`}>
              <Input id={`${prefix}-subtitle`} value={standard.subtitle} onChange={(event) => onChange({ subtitle: event.target.value })} placeholder="Ví dụ: Global Reporting Initiative" />
            </Field>
          </div>
          <Field label="Mô tả ngắn (hiện dưới logo ở khung theo nhóm)" htmlFor={`${prefix}-description`}>
            <Input id={`${prefix}-description`} value={standard.description} onChange={(event) => onChange({ description: event.target.value })} placeholder="Ví dụ: Kiểm kê khí nhà kính Scope 1, 2, 3" />
          </Field>
          <Field label="Tab Tổng quan" htmlFor={`${prefix}-overview`}>
            <Textarea id={`${prefix}-overview`} rows={5} value={standard.overview} onChange={(event) => onChange({ overview: event.target.value })} />
          </Field>
          <Field label="Tab Phạm vi áp dụng" htmlFor={`${prefix}-scope`}>
            <Textarea id={`${prefix}-scope`} rows={4} value={standard.scope} onChange={(event) => onChange({ scope: event.target.value })} />
          </Field>
          <Field label="Tab Lợi ích" htmlFor={`${prefix}-benefits`}>
            <Textarea id={`${prefix}-benefits`} rows={4} value={standard.benefits} onChange={(event) => onChange({ benefits: event.target.value })} />
          </Field>
          <p className="text-xs text-muted">
            Ba ô trên: dòng trống tách đoạn; mỗi dòng bắt đầu bằng &quot;- &quot; sẽ hiện thành gạch đầu dòng.
          </p>

          <div className="space-y-2">
            <p className="text-sm font-medium">Tab Tài liệu tham khảo</p>
            {standard.links.map((link, position) => (
              <div key={position} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] sm:items-center">
                <Input aria-label={`Tên liên kết ${position + 1}`} value={link.label} onChange={(event) => updateLink(position, { label: event.target.value })} placeholder="Tên tài liệu" />
                <Input aria-label={`Địa chỉ liên kết ${position + 1}`} value={link.url} onChange={(event) => updateLink(position, { url: event.target.value })} placeholder="https://..." />
                <IconButton label="Xóa liên kết" tone="danger" onClick={() => onChange({ links: standard.links.filter((_, linkIndex) => linkIndex !== position) })}>
                  <Trash2 aria-hidden className="size-4" />
                </IconButton>
              </div>
            ))}
            <Button
              variant="secondary"
              size="sm"
              disabled={standard.links.length >= REFERENCE_MAX_LINKS}
              onClick={() => onChange({ links: [...standard.links, { label: "", url: "" }] })}
              leadingIcon={<Plus aria-hidden className="size-4" />}
            >
              Thêm liên kết
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
