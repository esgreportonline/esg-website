"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useLocale, useT } from "@/features/locale";

import { PROGRESS_FLUSH_MS, SEGMENT_GAP_SECONDS } from "../constants";
import { localizedFileUrl } from "../lib/asset-url";
import { sendProgress } from "../services/learning.service";
import type { AssetMeta, AssetProgress, PlayedSegment } from "../types";

export function VideoPlayer({
  asset,
  onProgress,
}: {
  asset: AssetMeta;
  onProgress: (progress: AssetProgress) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const video = useRef<HTMLVideoElement>(null);
  const [buffering, setBuffering] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const open = useRef<{ start: number; last: number } | null>(null);
  const pending = useRef<PlayedSegment[]>([]);
  const sending = useRef(false);

  const close = useCallback(() => {
    const segment = open.current;
    const element = video.current;
    open.current = null;
    if (segment !== null && element !== null && segment.last - segment.start > 0.1) {
      pending.current.push({ start: segment.start, end: segment.last, rate: element.playbackRate });
    }
  }, []);

  const checkpoint = useCallback(() => {
    const segment = open.current;
    const element = video.current;
    if (segment !== null && element !== null && segment.last - segment.start > 0.1) {
      pending.current.push({ start: segment.start, end: segment.last, rate: element.playbackRate });
      segment.start = segment.last;
    }
  }, []);

  const flush = useCallback(
    async (keepalive = false) => {
      if (sending.current || pending.current.length === 0) {
        return;
      }
      const batch = pending.current.splice(0, 20);
      sending.current = true;
      try {
        onProgress(await sendProgress({ assetCode: asset.code, segments: batch }, keepalive));
      } catch {
        pending.current.unshift(...batch);
      } finally {
        sending.current = false;
      }
    },
    [asset.code, onProgress],
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        checkpoint();
      }
      void flush();
    }, PROGRESS_FLUSH_MS);
    const hide = () => {
      if (document.hidden) {
        video.current?.pause();
        close();
        void flush(true);
      }
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", hide);
      close();
      void flush(true);
    };
  }, [checkpoint, close, flush]);

  function handleTime() {
    const element = video.current;
    if (element === null || element.paused || element.seeking || document.hidden) {
      return;
    }
    const time = element.currentTime;
    const segment = open.current;
    if (segment === null) {
      open.current = { start: time, last: time };
      return;
    }
    if (time < segment.last || time - segment.last > SEGMENT_GAP_SECONDS) {
      close();
      open.current = { start: time, last: time };
      return;
    }
    segment.last = time;
  }

  function handleRate() {
    const element = video.current;
    if (element === null) {
      return;
    }
    close();
    if (element.playbackRate > asset.maxSpeed) {
      element.playbackRate = asset.maxSpeed;
    }
  }

  function stop() {
    close();
    void flush();
  }

  function retry() {
    setFailed(false);
    setBuffering(true);
    setAttempt((value) => value + 1);
  }

  return (
    <div className="relative">
    <video
      key={attempt}
      ref={video}
      src={localizedFileUrl(asset.fileUrl, locale)}
      controls
      controlsList="nodownload noplaybackrate"
      disablePictureInPicture
      playsInline
      preload="auto"
      aria-label={asset.title}
      className="aspect-video w-full rounded-card bg-black"
      onTimeUpdate={handleTime}
      onRateChange={handleRate}
      onPause={stop}
      onSeeking={close}
      onEnded={stop}
      onWaiting={() => setBuffering(true)}
      onCanPlay={() => setBuffering(false)}
      onPlaying={() => setBuffering(false)}
      onError={() => setFailed(true)}
    />
    {failed ? (
      <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-card bg-black/80 p-4 text-center text-sm text-white">
        <span>{t("Không tải được video. Kiểm tra kết nối mạng rồi thử lại.")}</span>
        <button type="button" onClick={retry} className="rounded-control bg-white px-3 py-1.5 font-semibold text-black">
          {t("Tải lại")}
        </button>
      </div>
    ) : buffering ? (
      <div role="status" className="pointer-events-none absolute left-3 top-3 rounded-control bg-black/70 px-2.5 py-1 text-xs text-white">
        {t("Đang tải video…")}
      </div>
    ) : null}
    </div>
  );
}
