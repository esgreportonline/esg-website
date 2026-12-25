"use client";

import {
  PRESS_MAX_ITEMS,
  parseVideoLink,
  pressInputSchema,
  type PressInput,
  type PressItem,
} from "@esg/shared";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Loader2,
  Newspaper,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import { useRef, useState } from "react";

import {
  Button,
  Card,
  Field,
  IconButton,
  Input,
  Textarea,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import { useNotify } from "@/features/backoffice/components/toast";
import {
  ApiError,
  errorMessage,
  sendForm,
  sendJson,
} from "@/features/backoffice/lib/api";
import { useUnsavedWarning } from "@/features/backoffice/lib/use-unsaved-warning";

interface Payload {
  config: PressInput;
  updatedAt: string | null;
}

interface PressEditorProps {
  initial: PressInput;
  onSaved: (next: Payload) => void;
}

const VIDEO_MAX_MB = 50;

function uniqueId(taken: ReadonlySet<string>): string {
  let counter = taken.size + 1;
  while (taken.has(`muc-${counter}`)) {
    counter += 1;
  }
  return `muc-${counter}`;
}

function moveItem<T>(
  items: readonly T[],
  index: number,
  direction: -1 | 1,
): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) {
    return [...items];
  }
  const next = [...items];
  const [item] = next.splice(index, 1);
  if (item !== undefined) {
    next.splice(target, 0, item);
  }
  return next;
}

async function uploadVideo(file: File): Promise<string> {
  const form = new FormData();
  form.set("video", file, file.name);
  const uploaded = await sendForm<{ url?: string }>(
    "/admin/upload/video",
    form,
  );
  if (typeof uploaded?.url !== "string") {
    throw new ApiError("Không nhận được đường dẫn video.", 502);
  }
  return uploaded.url;
}

const PROVIDER_NAMES = {
  youtube: "YouTube",
  vimeo: "Vimeo",
  facebook: "Facebook",
} as const;

export function PressEditor({ initial, onSaved }: PressEditorProps) {
  const notify = useNotify();
  const [config, setConfig] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [itemErrors, setItemErrors] = useState<Record<string, string>>({});
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const dirty = JSON.stringify(config) !== JSON.stringify(saved);
  useUnsavedWarning(dirty);

  function change(id: string, patch: Partial<PressItem>) {
    setConfig((current) => ({
      items: current.items.map((item) =>
        item.id === id ? ({ ...item, ...patch } as PressItem) : item,
      ),
    }));
  }

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function add(kind: PressItem["kind"]) {
    const id = uniqueId(new Set(config.items.map((item) => item.id)));
    setExpanded((current) => new Set(current).add(id));
    setConfig((current) => {
      const created: PressItem =
        kind === "video"
          ? {
              id,
              kind,
              title: "",
              source: "",
              description: "",
              videoUrl: "",
              videoLink: "",
            }
          : { id, kind, title: "", source: "", description: "", url: "" };
      return { items: [...current.items, created] };
    });
  }

  async function handleFile(id: string, file: File | undefined) {
    if (file === undefined) {
      return;
    }
    if (file.size > VIDEO_MAX_MB * 1024 * 1024) {
      setItemErrors((current) => ({
        ...current,
        [id]: `Video tối đa ${VIDEO_MAX_MB} MB. Hãy dán link YouTube nếu video lớn hơn.`,
      }));
      return;
    }
    setItemErrors((current) => ({ ...current, [id]: "" }));
    setUploadingId(id);
    try {
      const url = await uploadVideo(file);
      change(id, { videoUrl: url, videoLink: "" } as Partial<PressItem>);
    } catch (caught) {
      setItemErrors((current) => ({
        ...current,
        [id]: errorMessage(caught, "Không tải được video."),
      }));
    } finally {
      setUploadingId(null);
    }
  }

  async function handleSave() {
    if (isSaving) {
      return;
    }
    setError(null);
    const parsed = pressInputSchema.safeParse(config);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const [root, index] = issue?.path ?? [];
      const where =
        root === "items" && typeof index === "number"
          ? `Mục thứ ${index + 1}: `
          : "";
      setError(`${where}${issue?.message ?? "Dữ liệu chưa hợp lệ."}`);
      return;
    }
    setIsSaving(true);
    try {
      const next = await sendJson<Payload>("PUT", "/admin/press", parsed.data);
      setConfig(next.config);
      setSaved(next.config);
      onSaved(next);
      notify("Đã lưu báo chí và truyền hình.");
    } catch (caught) {
      setError(errorMessage(caught, "Không lưu được báo chí và truyền hình."));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {config.items.length === 0 ? (
        <p className="text-sm text-muted">Chưa có mục nào.</p>
      ) : null}
      <ol className="space-y-3">
        {config.items.map((item, index) => {
          const preview =
            item.kind === "video" && item.videoLink !== ""
              ? parseVideoLink(item.videoLink)
              : null;
          const linkInvalid =
            item.kind === "video" &&
            item.videoLink.trim() !== "" &&
            preview === null;
          const hasFile = item.kind === "video" && item.videoUrl !== "";
          const uploading = uploadingId === item.id;
          const open = expanded.has(item.id);
          return (
            <li key={item.id}>
              <Card className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => toggle(item.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <ChevronDown
                      aria-hidden
                      className={cn(
                        "size-4 shrink-0 text-subtle transition-transform",
                        !open && "-rotate-90",
                      )}
                    />
                    {item.kind === "video" ? (
                      <Video
                        aria-hidden
                        className="size-4 shrink-0 text-primary-700"
                      />
                    ) : (
                      <Newspaper
                        aria-hidden
                        className="size-4 shrink-0 text-primary-700"
                      />
                    )}
                    <span className="truncate text-sm font-semibold">
                      {item.title || "Mục mới chưa có tiêu đề"}
                    </span>
                    <span className="hidden shrink-0 text-xs text-muted sm:inline">
                      {item.kind === "video" ? "Video" : "Bài báo"}
                      {item.source ? ` · ${item.source}` : ""}
                    </span>
                    {index === 0 && item.kind === "video" ? (
                      <span className="hidden shrink-0 rounded-full bg-primary-50 sm:inline px-2 py-0.5 text-xs font-medium text-primary-700">
                        Nổi bật
                      </span>
                    ) : null}
                  </button>
                  <div className="flex items-center gap-1">
                    <IconButton
                      label="Chuyển lên"
                      disabled={index === 0}
                      onClick={() =>
                        setConfig((current) => ({
                          items: moveItem(current.items, index, -1),
                        }))
                      }
                    >
                      <ArrowUp aria-hidden className="size-4" />
                    </IconButton>
                    <IconButton
                      label="Chuyển xuống"
                      disabled={index === config.items.length - 1}
                      onClick={() =>
                        setConfig((current) => ({
                          items: moveItem(current.items, index, 1),
                        }))
                      }
                    >
                      <ArrowDown aria-hidden className="size-4" />
                    </IconButton>
                    <IconButton
                      label="Xóa mục"
                      tone="danger"
                      onClick={() =>
                        setConfig((current) => ({
                          items: current.items.filter(
                            (entry) => entry.id !== item.id,
                          ),
                        }))
                      }
                    >
                      <Trash2 aria-hidden className="size-4" />
                    </IconButton>
                  </div>
                </div>

                {open ? (
                  <div className="space-y-3 border-t border-border pt-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field
                        label="Tiêu đề"
                        htmlFor={`${item.id}-title`}
                        required
                      >
                        <Input
                          id={`${item.id}-title`}
                          value={item.title}
                          maxLength={160}
                          onChange={(event) =>
                            change(item.id, { title: event.target.value })
                          }
                        />
                      </Field>
                      <Field label="Nguồn" htmlFor={`${item.id}-source`}>
                        <Input
                          id={`${item.id}-source`}
                          placeholder="Ví dụ: VTV1, VnExpress (có thể để trống)"
                          value={item.source}
                          maxLength={80}
                          onChange={(event) =>
                            change(item.id, { source: event.target.value })
                          }
                        />
                      </Field>
                    </div>
                    <Field
                      label="Mô tả ngắn"
                      htmlFor={`${item.id}-description`}
                      hint="Tối đa 400 ký tự. Có thể để trống."
                    >
                      <Textarea
                        id={`${item.id}-description`}
                        rows={2}
                        value={item.description}
                        maxLength={400}
                        onChange={(event) =>
                          change(item.id, { description: event.target.value })
                        }
                      />
                    </Field>

                    {item.kind === "article" ? (
                      <Field
                        label="Link bài gốc"
                        htmlFor={`${item.id}-url`}
                        required
                        hint="Bắt đầu bằng https://"
                      >
                        <Input
                          id={`${item.id}-url`}
                          type="url"
                          value={item.url}
                          maxLength={500}
                          placeholder="https://"
                          onChange={(event) =>
                            change(item.id, { url: event.target.value })
                          }
                        />
                      </Field>
                    ) : (
                      <div className="space-y-3 rounded-lg border border-border p-3">
                        <Field
                          label="Dán link video"
                          htmlFor={`${item.id}-link`}
                          hint="Dán link xem video trên YouTube, Vimeo hoặc Facebook, không cần lấy mã nhúng."
                          error={
                            linkInvalid
                              ? "Link chưa đúng. Hỗ trợ link video YouTube, Vimeo hoặc Facebook."
                              : undefined
                          }
                        >
                          <Input
                            id={`${item.id}-link`}
                            value={item.videoLink}
                            disabled={hasFile}
                            placeholder="https://www.youtube.com/watch?v=..."
                            onChange={(event) =>
                              change(item.id, { videoLink: event.target.value })
                            }
                          />
                        </Field>
                        {preview ? (
                          <p className="text-sm text-muted">
                            Nhận diện: video {PROVIDER_NAMES[preview.provider]}.{" "}
                            <a
                              href={preview.watchUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary-700 underline"
                            >
                              Mở video để kiểm tra
                            </a>
                          </p>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-3 text-sm">
                          <span className="text-muted">hoặc</span>
                          <input
                            ref={(node) => {
                              fileInputs.current[item.id] = node;
                            }}
                            type="file"
                            accept="video/mp4,video/webm"
                            className="sr-only"
                            tabIndex={-1}
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              event.target.value = "";
                              void handleFile(item.id, file);
                            }}
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={uploading || item.videoLink.trim() !== ""}
                            onClick={() => fileInputs.current[item.id]?.click()}
                            leadingIcon={
                              uploading ? (
                                <Loader2
                                  aria-hidden
                                  className="size-4 animate-spin"
                                />
                              ) : (
                                <Upload aria-hidden className="size-4" />
                              )
                            }
                          >
                            {uploading
                              ? "Đang tải video..."
                              : hasFile
                                ? "Đổi video khác"
                                : `Tải video lên (tối đa ${VIDEO_MAX_MB} MB)`}
                          </Button>
                          {hasFile ? (
                            <>
                              <span className="text-muted">
                                Đã tải video lên.
                              </span>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  change(item.id, {
                                    videoUrl: "",
                                  } as Partial<PressItem>)
                                }
                              >
                                Bỏ video đã tải
                              </Button>
                            </>
                          ) : null}
                        </div>
                        {hasFile ? (
                          <video
                            src={item.videoUrl}
                            controls
                            preload="metadata"
                            className="aspect-video w-full max-w-md rounded-lg bg-black"
                          />
                        ) : null}
                        {itemErrors[item.id] ? (
                          <p role="alert" className="text-sm text-danger-600">
                            {itemErrors[item.id]}
                          </p>
                        ) : null}
                      </div>
                    )}
                  </div>
                ) : null}
              </Card>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={config.items.length >= PRESS_MAX_ITEMS}
          onClick={() => add("video")}
          leadingIcon={<Video aria-hidden className="size-4" />}
        >
          Thêm video
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={config.items.length >= PRESS_MAX_ITEMS}
          onClick={() => add("article")}
          leadingIcon={<Newspaper aria-hidden className="size-4" />}
        >
          Thêm bài báo ngoài
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div aria-live="polite" className="text-sm">
          {error ? (
            <span role="alert" className="text-danger-600">
              {error}
            </span>
          ) : dirty ? (
            <span className="text-muted">Có thay đổi chưa lưu.</span>
          ) : null}
        </div>
        <Button
          disabled={isSaving || !dirty || uploadingId !== null}
          onClick={() => void handleSave()}
          leadingIcon={
            isSaving ? (
              <Loader2 aria-hidden className="size-4 animate-spin" />
            ) : null
          }
        >
          {isSaving ? "Đang lưu..." : "Lưu báo chí và truyền hình"}
        </Button>
      </div>
    </div>
  );
}
