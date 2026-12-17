"use client";

import { Expand, Maximize2, Minimize2, MoveHorizontal, ScanSearch, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";

import { useT } from "@/features/locale";

const MIN_SCALE = 1;
const MAX_SCALE = 8;
const STEP = 1.4;
const DOUBLE_TAP_SCALE = 2.5;

interface View {
  scale: number;
  x: number;
  y: number;
}

const HOME: View = { scale: 1, x: 0, y: 0 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function ToolButton({
  label,
  onClick,
  disabled = false,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-10 items-center justify-center rounded-control border border-border bg-surface text-foreground hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export function ZoomableImage({
  src,
  alt,
  frameClass = "h-[60vh] sm:h-[70vh]",
}: {
  src: string;
  alt: string;
  frameClass?: string;
}) {
  const t = useT();
  const frame = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ distance: number; scale: number } | null>(null);
  const lastTap = useRef(0);
  const moved = useRef(false);
  const [view, setView] = useState<View>(HOME);
  const [dragging, setDragging] = useState(false);
  const [full, setFull] = useState(false);
  const [loaded, setLoaded] = useState<{ src: string; ok: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const shownSrc = attempt === 0 ? src : `${src}${src.includes("?") ? "&" : "?"}retry=${attempt}`;
  const status = loaded === null || loaded.src !== shownSrc ? "loading" : loaded.ok ? "ready" : "error";

  const limits = useCallback((scale: number): { x: number; y: number } => {
    const box = frame.current;
    const img = image.current;
    if (box === null || img === null) {
      return { x: 0, y: 0 };
    }
    return {
      x: Math.max(0, (img.clientWidth * scale - box.clientWidth) / 2),
      y: Math.max(0, (img.clientHeight * scale - box.clientHeight) / 2),
    };
  }, []);

  const place = useCallback(
    (scale: number, x: number, y: number) => {
      const next = clamp(scale, MIN_SCALE, MAX_SCALE);
      const max = limits(next);
      setView({ scale: next, x: clamp(x, -max.x, max.x), y: clamp(y, -max.y, max.y) });
    },
    [limits],
  );

  const zoomAt = useCallback(
    (factor: number, pointX: number, pointY: number) => {
      const box = frame.current;
      if (box === null) {
        return;
      }
      const rect = box.getBoundingClientRect();
      const cx = pointX - (rect.left + rect.width / 2);
      const cy = pointY - (rect.top + rect.height / 2);
      setView((current) => {
        const next = clamp(current.scale * factor, MIN_SCALE, MAX_SCALE);
        const ratio = next / current.scale;
        const max = limits(next);
        return {
          scale: next,
          x: clamp(cx - (cx - current.x) * ratio, -max.x, max.x),
          y: clamp(cy - (cy - current.y) * ratio, -max.y, max.y),
        };
      });
    },
    [limits],
  );

  const zoomCenter = useCallback(
    (factor: number) => {
      const box = frame.current;
      if (box === null) {
        return;
      }
      const rect = box.getBoundingClientRect();
      zoomAt(factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
    },
    [zoomAt],
  );

  function fitWidth() {
    const box = frame.current;
    const img = image.current;
    if (box === null || img === null || img.clientWidth === 0) {
      return;
    }
    const scale = clamp(box.clientWidth / img.clientWidth, MIN_SCALE, MAX_SCALE);
    const max = limits(scale);
    setView({ scale, x: 0, y: max.y });
  }

  function actualSize() {
    const img = image.current;
    if (img === null || img.clientWidth === 0 || img.naturalWidth === 0) {
      return;
    }
    place(img.naturalWidth / img.clientWidth, 0, 0);
  }

  useEffect(() => {
    const box = frame.current;
    if (box === null) {
      return;
    }
    function onWheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey && !full) {
        return;
      }
      event.preventDefault();
      zoomAt(event.deltaY < 0 ? 1.15 : 1 / 1.15, event.clientX, event.clientY);
    }
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [full, zoomAt]);

  useEffect(() => {
    if (!full) {
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setFull(false);
        setView(HOME);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [full]);

  useEffect(() => {
    const box = frame.current;
    if (box === null) {
      return;
    }
    const observer = new ResizeObserver(() => setView((current) => {
      const max = limits(current.scale);
      return { scale: current.scale, x: clamp(current.x, -max.x, max.x), y: clamp(current.y, -max.y, max.y) };
    }));
    observer.observe(box);
    return () => observer.disconnect();
  }, [limits]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    moved.current = false;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      if (a !== undefined && b !== undefined) {
        gesture.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), scale: view.scale };
      }
    }
    setDragging(true);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const previous = pointers.current.get(event.pointerId);
    if (previous === undefined) {
      return;
    }
    const current = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, current);
    if (pointers.current.size >= 2 && gesture.current !== null) {
      const [a, b] = [...pointers.current.values()];
      if (a !== undefined && b !== undefined) {
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        const target = gesture.current.scale * (distance / gesture.current.distance);
        zoomAt(target / view.scale, (a.x + b.x) / 2, (a.y + b.y) / 2);
        moved.current = true;
      }
      return;
    }
    const dx = current.x - previous.x;
    const dy = current.y - previous.y;
    if (Math.abs(dx) + Math.abs(dy) > 0) {
      moved.current = true;
    }
    if (view.scale > 1) {
      place(view.scale, view.x + dx, view.y + dy);
    }
  }

  function onPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) {
      gesture.current = null;
    }
    if (pointers.current.size === 0) {
      setDragging(false);
      if (!moved.current && event.type === "pointerup") {
        const now = Date.now();
        if (now - lastTap.current < 320) {
          lastTap.current = 0;
          if (view.scale > 1) {
            setView(HOME);
          } else {
            zoomAt(DOUBLE_TAP_SCALE, event.clientX, event.clientY);
          }
        } else {
          lastTap.current = now;
        }
      }
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const move = 60;
    if (event.key === "+" || event.key === "=") {
      zoomCenter(STEP);
    } else if (event.key === "-") {
      zoomCenter(1 / STEP);
    } else if (event.key === "0") {
      setView(HOME);
    } else if (event.key === "ArrowLeft" && view.scale > 1) {
      place(view.scale, view.x + move, view.y);
    } else if (event.key === "ArrowRight" && view.scale > 1) {
      place(view.scale, view.x - move, view.y);
    } else if (event.key === "ArrowUp" && view.scale > 1) {
      place(view.scale, view.x, view.y + move);
    } else if (event.key === "ArrowDown" && view.scale > 1) {
      place(view.scale, view.x, view.y - move);
    } else {
      return;
    }
    event.preventDefault();
  }

  const zoomed = view.scale > 1.001;
  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <ToolButton label={t("Thu nhỏ")} onClick={() => zoomCenter(1 / STEP)} disabled={!zoomed}>
        <ZoomOut aria-hidden className="size-5" />
      </ToolButton>
      <span className="min-w-14 text-center text-sm tabular-nums text-muted" aria-live="polite">
        {Math.round(view.scale * 100)}%
      </span>
      <ToolButton label={t("Phóng to")} onClick={() => zoomCenter(STEP)} disabled={view.scale >= MAX_SCALE}>
        <ZoomIn aria-hidden className="size-5" />
      </ToolButton>
      <ToolButton label={t("Vừa khung hình")} onClick={() => setView(HOME)} disabled={!zoomed}>
        <ScanSearch aria-hidden className="size-5" />
      </ToolButton>
      <ToolButton label={t("Vừa chiều rộng")} onClick={fitWidth}>
        <MoveHorizontal aria-hidden className="size-5" />
      </ToolButton>
      <ToolButton label={t("Kích thước gốc")} onClick={actualSize}>
        <Expand aria-hidden className="size-5" />
      </ToolButton>
      <div className="ml-auto">
        <ToolButton label={full ? t("Đóng toàn màn hình") : t("Toàn màn hình")} onClick={() => {
            setFull(!full);
            setView(HOME);
          }}>
          {full ? <Minimize2 aria-hidden className="size-5" /> : <Maximize2 aria-hidden className="size-5" />}
        </ToolButton>
      </div>
    </div>
  );

  return (
    <div
      className={
        full ? "fixed inset-0 z-50 flex flex-col gap-3 bg-surface p-3 sm:p-4" : "space-y-3"
      }
      role={full ? "dialog" : undefined}
      aria-modal={full ? true : undefined}
      aria-label={full ? alt : undefined}
    >
      {toolbar}
      <div
        ref={frame}
        tabIndex={0}
        role="group"
        aria-label={alt}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        style={{ touchAction: zoomed || full ? "none" : "pan-y" }}
        className={`relative flex select-none items-center justify-center overflow-hidden rounded-card border border-border bg-surface-muted ${
          full ? "min-h-0 flex-1" : frameClass
        } ${zoomed ? (dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={image}
          src={shownSrc}
          alt={alt}
          draggable={false}
          onLoad={() => {
            setView(HOME);
            setLoaded({ src: shownSrc, ok: true });
          }}
          onError={() => setLoaded({ src: shownSrc, ok: false })}
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
            transition: dragging ? "none" : "transform 120ms ease-out",
          }}
          className={`max-h-full max-w-full object-contain ${status === "ready" ? "" : "invisible"}`}
        />
        {status !== "ready" ? (
          <div
            role={status === "error" ? "alert" : "status"}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm text-muted"
          >
            {status === "loading" ? (
              <span>{t("Đang tải ảnh…")}</span>
            ) : (
              <>
                <span>{t("Không tải được ảnh. Kiểm tra kết nối mạng rồi thử lại.")}</span>
                <button
                  type="button"
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => setAttempt((value) => value + 1)}
                  className="rounded-control border border-border bg-surface px-3 py-1.5 font-semibold text-foreground"
                >
                  {t("Tải lại")}
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>
      <p className="text-xs text-muted">
        {t("Bấm đúp để phóng to. Kéo để di chuyển. Trên điện thoại dùng hai ngón tay để phóng to hoặc thu nhỏ.")}
      </p>
    </div>
  );
}
