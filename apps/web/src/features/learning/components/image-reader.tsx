"use client";

import { useEffect, useRef, useState } from "react";

import { useT } from "@/features/locale";

import { PROGRESS_FLUSH_MS } from "../constants";
import { sendProgress } from "../services/learning.service";
import type { AssetMeta, AssetProgress } from "../types";

export function ImageReader({
  asset,
  onProgress,
}: {
  asset: AssetMeta;
  onProgress: (progress: AssetProgress) => void;
}) {
  const t = useT();
  const unsent = useRef(0);
  const sending = useRef(false);
  const [seconds, setSeconds] = useState(asset.progress.activeSeconds);

  useEffect(() => {
    async function flush(keepalive = false) {
      const amount = Math.min(unsent.current, 120);
      if (sending.current || amount < 1) {
        return;
      }
      unsent.current -= amount;
      sending.current = true;
      try {
        onProgress(await sendProgress({ assetCode: asset.code, activeSeconds: amount }, keepalive));
      } catch {
        unsent.current += amount;
      } finally {
        sending.current = false;
      }
    }
    const tick = window.setInterval(() => {
      if (!document.hidden && document.hasFocus()) {
        unsent.current += 1;
        setSeconds((value) => value + 1);
      }
    }, 1000);
    const send = window.setInterval(() => void flush(), PROGRESS_FLUSH_MS);
    const leave = () => void flush(true);
    window.addEventListener("pagehide", leave);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(send);
      window.removeEventListener("pagehide", leave);
      void flush(true);
    };
  }, [asset.code, onProgress]);

  const left = Math.max(0, Math.ceil(asset.readSeconds - seconds));

  return (
    <div className="space-y-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={asset.fileUrl}
        alt={asset.description || asset.title}
        className="max-h-[70vh] w-full rounded-card border border-border bg-surface object-contain"
      />
      <p className="text-sm text-muted" aria-live="polite">
        {asset.progress.completed || left === 0
          ? t("Bạn đã đọc đủ thời gian yêu cầu.")
          : t("Đọc thêm khoảng {seconds} giây để hoàn thành.", { seconds: left })}
      </p>
    </div>
  );
}
