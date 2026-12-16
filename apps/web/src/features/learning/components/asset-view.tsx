"use client";

import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { Container, LoadingRegion, Skeleton } from "@/components/ui";
import { EmailOtpForm } from "@/features/account";
import { LocaleLink, useT } from "@/features/locale";

import { MY_COURSES_PATH, assetPath } from "../constants";
import { fetchAsset, fetchMyCourses } from "../services/learning.service";
import type { AssetMeta, AssetProgress, CourseView } from "../types";
import { ImageReader } from "./image-reader";
import { VideoPlayer } from "./video-player";

type State =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "failed" }
  | { kind: "ready"; asset: AssetMeta };

const navClass =
  "inline-flex min-h-11 flex-1 items-center gap-2 rounded-control border px-4 py-2 text-sm font-medium";

function CourseNav({ code, completed }: { code: string; completed: boolean }) {
  const t = useT();
  const preferred = useSearchParams().get("c");
  const [courses, setCourses] = useState<CourseView[] | null>(null);

  useEffect(() => {
    let active = true;
    void fetchMyCourses()
      .then((result) => {
        if (active) {
          setCourses(result?.courses ?? []);
        }
      })
      .catch(() => {
        if (active) {
          setCourses([]);
        }
      });
    return () => {
      active = false;
    };
  }, [code]);

  const course =
    courses?.find((item) => item.enrollmentId === preferred && item.assets.some((asset) => asset.code === code)) ??
    courses?.find((item) => item.assets.some((asset) => asset.code === code));
  if (course === undefined) {
    return null;
  }
  const index = course.assets.findIndex((asset) => asset.code === code);
  const previous = course.assets[index - 1];
  const next = course.assets[index + 1];

  return (
    <nav aria-label={t("Chuyển học liệu")} className="space-y-3 border-t border-border pt-4">
      <p className="text-sm text-muted">
        {t("Học liệu {current}/{total}", { current: index + 1, total: course.assets.length })} · Level {course.level}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        {previous === undefined ? (
          <span className="hidden flex-1 sm:block" />
        ) : (
          <LocaleLink
            href={assetPath(previous.code, course.enrollmentId)}
            className={`${navClass} border-border bg-surface hover:bg-surface-muted`}
          >
            <ArrowLeft aria-hidden className="size-4 shrink-0" />
            <span className="min-w-0">
              <span className="block text-xs font-normal text-muted">{t("Học liệu trước")}</span>
              <span className="block truncate">{previous.title}</span>
            </span>
          </LocaleLink>
        )}
        {next === undefined ? (
          <LocaleLink
            href={MY_COURSES_PATH}
            className={`${navClass} justify-end border-primary-700 bg-primary-700 text-white hover:bg-primary-800`}
          >
            <span className="min-w-0 text-right">
              <span className="block text-xs font-normal text-white/80">{t("Đã đến học liệu cuối")}</span>
              <span className="block truncate">{t("Về khóa học của tôi")}</span>
            </span>
            <ArrowRight aria-hidden className="size-4 shrink-0" />
          </LocaleLink>
        ) : (
          <LocaleLink
            href={assetPath(next.code, course.enrollmentId)}
            className={`${navClass} justify-end ${
              completed
                ? "border-primary-700 bg-primary-700 text-white hover:bg-primary-800"
                : "border-border bg-surface hover:bg-surface-muted"
            }`}
          >
            <span className="min-w-0 text-right">
              <span className={`block text-xs font-normal ${completed ? "text-white/80" : "text-muted"}`}>
                {t("Học liệu tiếp theo")}
              </span>
              <span className="block truncate">{next.title}</span>
            </span>
            <ArrowRight aria-hidden className="size-4 shrink-0" />
          </LocaleLink>
        )}
      </div>
    </nav>
  );
}

export function AssetView({ code }: { code: string }) {
  const t = useT();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [progress, setProgress] = useState<AssetProgress | null>(null);

  const fetchState = useCallback(async (): Promise<State> => {
    try {
      const asset = await fetchAsset(code);
      return asset === null ? { kind: "signed-out" } : { kind: "ready", asset };
    } catch {
      return { kind: "failed" };
    }
  }, [code]);

  const apply = useCallback((next: State) => {
    setState(next);
    setProgress(next.kind === "ready" ? next.asset.progress : null);
  }, []);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    apply(await fetchState());
  }, [apply, fetchState]);

  useEffect(() => {
    let active = true;
    void fetchState().then((next) => {
      if (active) {
        apply(next);
      }
    });
    return () => {
      active = false;
    };
  }, [apply, fetchState]);

  const onProgress = useCallback((next: AssetProgress) => setProgress(next), []);

  return (
    <main>
      <Container className="max-w-4xl space-y-4 py-8">
        <LocaleLink
          href={MY_COURSES_PATH}
          className="inline-flex items-center gap-1.5 text-sm text-muted hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {t("Khóa học của tôi")}
        </LocaleLink>
        {state.kind === "loading" ? (
          <LoadingRegion label={t("Đang tải...")}>
            <Skeleton className="aspect-video w-full" />
          </LoadingRegion>
        ) : null}
        {state.kind === "signed-out" ? (
          <EmailOtpForm idPrefix="learning-asset" required onVerified={load} />
        ) : null}
        {state.kind === "failed" ? (
          <p role="alert" className="text-sm text-danger-600">
            {t("Không tải được học liệu. Vui lòng thử lại.")}
          </p>
        ) : null}
        {state.kind === "ready" ? (
          <>
            <h1 className="text-2xl font-bold text-primary-800">{state.asset.title}</h1>
            {state.asset.kind === "video" ? (
              <>
                <VideoPlayer asset={state.asset} onProgress={onProgress} />
                <p className="text-sm text-muted">
                  {t("Xem liền mạch, không tua và không tăng tốc. Phần xem hợp lệ mới được tính vào tiến độ.")}
                </p>
              </>
            ) : (
              <ImageReader asset={state.asset} onProgress={onProgress} />
            )}
            <div className="space-y-1">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress?.percent ?? 0}
                aria-label={t("Tiến độ học liệu")}
                className="h-2 overflow-hidden rounded-full bg-surface-muted"
              >
                <div
                  className="h-full bg-primary-600 transition-[width]"
                  style={{ width: `${progress?.percent ?? 0}%` }}
                />
              </div>
              {progress?.completed ? (
                <p className="flex items-center gap-1.5 text-sm font-medium text-primary-700">
                  <CheckCircle2 aria-hidden className="size-4" />
                  {t("Đã hoàn thành học liệu này.")}
                </p>
              ) : (
                <p className="text-sm text-muted">
                  {t("Đã hoàn thành {percent}%", { percent: progress?.percent ?? 0 })}
                </p>
              )}
            </div>
            <CourseNav code={code} completed={progress?.completed ?? false} />
          </>
        ) : null}
      </Container>
    </main>
  );
}
