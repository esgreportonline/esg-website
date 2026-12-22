"use client";

import type { FeaturedClientLogo, FeaturedClientTab } from "@esg/shared";
import { ArrowDown, ArrowUp, ChevronDown, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { Button, Card, Field, IconButton, Input } from "@/components/ui";
import { uploadImage } from "@/features/about-admin/lib/upload-image";
import { errorMessage } from "@/features/backoffice/lib/api";
import { cn } from "@/lib/cn";

import type { NewLogo } from "./featured-clients-editor";

interface TabEditorProps {
  tab: FeaturedClientTab;
  index: number;
  total: number;
  onRename: (name: string) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  onAddLogos: (items: readonly NewLogo[]) => void;
  onChangeLogo: (logoId: string, patch: Partial<FeaturedClientLogo>) => void;
  onMoveLogo: (position: number, direction: -1 | 1) => void;
  onRemoveLogo: (logoId: string) => void;
}

function nameFromFile(file: File): string {
  return file.name
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim()
    .slice(0, 80);
}

export function TabEditor({
  tab,
  index,
  total,
  onRename,
  onMove,
  onRemove,
  onAddLogos,
  onChangeLogo,
  onMoveLogo,
  onRemoveLogo,
}: TabEditorProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<string | null>(null);
  const [open, setOpen] = useState(tab.name === "");
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const prefix = `tab-${tab.id}`;

  function pick(replaceId: string | null) {
    replaceRef.current = replaceId;
    if (inputRef.current) {
      inputRef.current.multiple = replaceId === null;
      inputRef.current.click();
    }
  }

  async function handleFiles(list: FileList) {
    const files = Array.from(list);
    const replaceId = replaceRef.current;
    setErrors([]);
    setUploading(true);
    const added: NewLogo[] = [];
    const failed: string[] = [];
    try {
      for (const file of replaceId === null ? files : files.slice(0, 1)) {
        try {
          const logoUrl = await uploadImage(file);
          if (replaceId === null) {
            added.push({ name: nameFromFile(file), logoUrl });
          } else {
            onChangeLogo(replaceId, { logoUrl });
          }
        } catch (caught) {
          failed.push(`${file.name}: ${errorMessage(caught, "Không tải được ảnh.")}`);
        }
      }
      if (added.length > 0) {
        onAddLogos(added);
      }
      setErrors(failed);
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-subtle transition-transform", !open && "-rotate-90")} />
          <span className="truncate text-sm font-semibold">{tab.name || "Tab mới"}</span>
          <span className="shrink-0 text-xs text-muted">{tab.logos.length} logo</span>
        </button>
        <span className="flex shrink-0">
          <IconButton label="Chuyển tab lên" disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp aria-hidden className="size-4" />
          </IconButton>
          <IconButton label="Chuyển tab xuống" disabled={index === total - 1} onClick={() => onMove(1)}>
            <ArrowDown aria-hidden className="size-4" />
          </IconButton>
          <IconButton label="Xóa tab" tone="danger" onClick={onRemove}>
            <Trash2 aria-hidden className="size-4" />
          </IconButton>
        </span>
      </div>

      {open ? (
        <div className="mt-4 space-y-4 border-t border-border pt-4">
          <Field label="Tên tab (ngành nghề)" htmlFor={`${prefix}-name`} required>
            <Input
              id={`${prefix}-name`}
              value={tab.name}
              onChange={(event) => onRename(event.target.value)}
              placeholder="Ví dụ: Ngân hàng & Tài chính"
            />
          </Field>

          <div className="space-y-2">
            <p className="text-sm font-medium">Logo trong tab này</p>
            {tab.logos.length === 0 ? <p className="text-sm text-muted">Chưa có logo nào. Tab chưa có logo sẽ không hiện trên website.</p> : null}
            <ul className="space-y-2">
              {tab.logos.map((logo, position) => (
                <li key={logo.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => pick(logo.id)}
                    title="Bấm để đổi ảnh"
                    aria-label={`Đổi ảnh của ${logo.name || "logo"}`}
                    className="flex h-12 w-24 shrink-0 items-center justify-center rounded-control border border-border bg-white p-1.5 hover:border-border-strong disabled:opacity-60"
                  >
                    <img src={logo.logoUrl} alt="" className="max-h-full max-w-full object-contain" />
                  </button>
                  <Input
                    aria-label={`Tên đơn vị của logo ${position + 1}`}
                    value={logo.name}
                    onChange={(event) => onChangeLogo(logo.id, { name: event.target.value })}
                    placeholder="Tên đơn vị"
                    className="min-w-0 flex-1"
                  />
                  <span className="flex shrink-0">
                    <IconButton label="Chuyển logo lên" disabled={position === 0} onClick={() => onMoveLogo(position, -1)}>
                      <ArrowUp aria-hidden className="size-4" />
                    </IconButton>
                    <IconButton
                      label="Chuyển logo xuống"
                      disabled={position === tab.logos.length - 1}
                      onClick={() => onMoveLogo(position, 1)}
                    >
                      <ArrowDown aria-hidden className="size-4" />
                    </IconButton>
                    <IconButton label="Xóa logo" tone="danger" onClick={() => onRemoveLogo(logo.id)}>
                      <Trash2 aria-hidden className="size-4" />
                    </IconButton>
                  </span>
                </li>
              ))}
            </ul>
            <Button
              variant="secondary"
              size="sm"
              disabled={uploading}
              onClick={() => pick(null)}
              leadingIcon={
                uploading ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ImagePlus aria-hidden className="size-4" />
              }
            >
              {uploading ? "Đang tải ảnh..." : "Thêm logo (chọn được nhiều ảnh)"}
            </Button>
            <p className="text-xs text-muted">
              Mỗi ảnh thành một logo, tên đơn vị lấy từ tên tệp (sửa lại nếu cần). Bấm vào ảnh nhỏ để đổi ảnh khác.
              Ảnh ngang tỉ lệ 2:1 (ví dụ 600 × 300 px), nền trong suốt hoặc trắng, tối đa 3 MB.
            </p>
            {errors.length > 0 ? (
              <ul role="alert" className="space-y-0.5 text-xs text-danger-600">
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            ) : null}
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              tabIndex={-1}
              onChange={(event) => {
                if (event.target.files && event.target.files.length > 0) {
                  void handleFiles(event.target.files);
                }
              }}
            />
          </div>
        </div>
      ) : null}
    </Card>
  );
}
