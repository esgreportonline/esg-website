"use client";

import { Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui";
import { errorMessage, sendForm, sendJson } from "@/features/backoffice/lib/api";

import type { ReleaseAsset } from "../types";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/webm"];

function readDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const done = (seconds: number) => {
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => done(Number.isFinite(video.duration) ? Math.round(video.duration) : 0);
    video.onerror = () => done(0);
    video.src = url;
  });
}

function pickCode(prefix: string, base: string, taken: ReadonlySet<string>): string {
  const clean = base.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 30) || Date.now().toString(36).toUpperCase();
  let code = `${prefix}-${clean}`;
  let n = 2;
  while (taken.has(code)) {
    code = `${prefix}-${clean}-${n}`;
    n += 1;
  }
  return code;
}

export function QuestionMediaUpload({
  releaseId,
  questionCode,
  existingCodes,
  disabled,
  onUploaded,
}: {
  releaseId: string;
  questionCode: string;
  existingCodes: readonly string[];
  disabled: boolean;
  onUploaded: (asset: ReleaseAsset) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; kind: "image" | "video"; name: string } | null>(null);

  useEffect(
    () => () => {
      if (preview !== null) {
        URL.revokeObjectURL(preview.url);
      }
    },
    [preview],
  );

  async function pick(file: File | undefined) {
    if (file === undefined) {
      return;
    }
    const isImage = IMAGE_TYPES.includes(file.type);
    const isVideo = VIDEO_TYPES.includes(file.type);
    if (!isImage && !isVideo) {
      setError("Chỉ nhận ảnh PNG, JPG, WEBP hoặc video MP4, WEBM.");
      return;
    }
    const kind = isVideo ? "video" : "image";
    const code = pickCode(isVideo ? "VID" : "IMG", questionCode, new Set(existingCodes));
    const title = file.name.replace(/\.[^.]+$/, "").slice(0, 200) || code;
    setBusy(true);
    setError(null);
    let created = false;
    try {
      const durationSeconds = isVideo ? await readDuration(file) : 0;
      await sendJson("POST", `/admin/learning/releases/${releaseId}/assets`, {
        code,
        kind,
        title,
        durationSeconds,
        approval: "pending",
      });
      created = true;
      const form = new FormData();
      form.set("file", file);
      const result = await sendForm<{ mime: string; size: number }>(
        `/admin/learning/releases/${releaseId}/assets/${code}/file`,
        form,
      );
      setPreview({ url: URL.createObjectURL(file), kind, name: file.name });
      onUploaded({
        code,
        kind,
        title,
        description: "",
        durationSeconds,
        approval: "pending",
        mandatory: false,
        mandatoryPlatform: false,
        studyLevels: [],
        questionCount: 0,
        hasFile: true,
        mime: result.mime,
        size: result.size,
      });
    } catch (caught) {
      if (created) {
        try {
          await sendJson("DELETE", `/admin/learning/releases/${releaseId}/assets/${code}`);
        } catch {
          setError("Tải tệp lỗi và chưa dọn được học liệu tạm. Hãy xóa mã " + code + " ở thẻ Học liệu.");
          setBusy(false);
          return;
        }
      }
      setError(errorMessage(caught, "Không tải được tệp."));
    }
    setBusy(false);
    if (input.current) {
      input.current.value = "";
    }
  }

  return (
    <div className="space-y-2 sm:col-span-2">
      <input
        ref={input}
        type="file"
        hidden
        accept={[...IMAGE_TYPES, ...VIDEO_TYPES].join(",")}
        aria-label="Chọn ảnh hoặc video cho câu hỏi"
        onChange={(event) => void pick(event.target.files?.[0])}
      />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={disabled || busy}
        loading={busy}
        leadingIcon={<Upload aria-hidden className="size-4" />}
        onClick={() => input.current?.click()}
      >
        Tải ảnh hoặc video mới cho câu này
      </Button>
      <p className="text-xs text-muted">
        Hệ thống tự tạo học liệu mới và gán cho câu hỏi. Ảnh PNG, JPG, WEBP hoặc video MP4, WEBM, tối đa 50 MB.
      </p>
      {error !== null ? (
        <p role="alert" className="text-sm text-danger-600">
          {error}
        </p>
      ) : null}
      {preview !== null ? (
        <div className="space-y-1">
          <p className="text-xs text-muted">Vừa tải: {preview.name}</p>
          {preview.kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview.url} alt={preview.name} className="max-h-48 rounded-control border border-border object-contain" />
          ) : (
            <video src={preview.url} controls className="max-h-48 rounded-control bg-black" />
          )}
        </div>
      ) : null}
    </div>
  );
}
