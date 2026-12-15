"use client";

import { CheckCircle2, Circle, PlayCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Card, Container, LoadingRegion, Skeleton } from "@/components/ui";
import { EmailOtpForm } from "@/features/account";
import { LocaleLink, useT } from "@/features/locale";

import { CATALOG_PATH, INDUSTRY_LABELS, LEVEL_INFO, assetPath } from "../constants";
import { fetchMyCourses } from "../services/learning.service";
import type { CourseView } from "../types";

type State =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "failed" }
  | { kind: "ready"; released: boolean; courses: CourseView[] };

export function MyCoursesView() {
  const t = useT();
  const [state, setState] = useState<State>({ kind: "loading" });

  const fetchState = useCallback(async (): Promise<State> => {
    try {
      const result = await fetchMyCourses();
      return result === null
        ? { kind: "signed-out" }
        : { kind: "ready", released: result.released, courses: result.courses };
    } catch {
      return { kind: "failed" };
    }
  }, []);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    setState(await fetchState());
  }, [fetchState]);

  useEffect(() => {
    let active = true;
    void fetchState().then((next) => {
      if (active) {
        setState(next);
      }
    });
    return () => {
      active = false;
    };
  }, [fetchState]);

  return (
    <main>
      <Container className="max-w-4xl space-y-6 py-8">
        <h1 className="text-3xl font-bold text-primary-800">{t("Khóa học của tôi")}</h1>
        {state.kind === "loading" ? (
          <LoadingRegion label={t("Đang tải...")}>
            <Skeleton className="h-40 w-full" />
          </LoadingRegion>
        ) : null}
        {state.kind === "signed-out" ? <EmailOtpForm idPrefix="my-courses" required onVerified={load} /> : null}
        {state.kind === "failed" ? (
          <p role="alert" className="text-sm text-danger-600">
            {t("Không tải được khóa học. Vui lòng thử lại.")}
          </p>
        ) : null}
        {state.kind === "ready" && state.courses.length === 0 ? (
          <Card className="p-6 text-center">
            <p className="text-sm font-medium">{t("Bạn chưa ghi danh khóa học nào.")}</p>
            <LocaleLink
              href={CATALOG_PATH}
              className="mt-4 inline-flex min-h-10 items-center rounded-control bg-primary-800 px-4 text-sm font-medium text-white hover:bg-primary-900"
            >
              {t("Xem các cấp")}
            </LocaleLink>
          </Card>
        ) : null}
        {state.kind === "ready"
          ? state.courses.map((course) => (
              <Card key={course.enrollmentId} className="space-y-4 p-5">
                <div>
                  <h2 className="text-lg font-semibold">
                    Level {course.level}: {LEVEL_INFO[course.level]?.name}
                    {course.industry === "general" ? "" : ` · ${t(INDUSTRY_LABELS[course.industry])}`}
                  </h2>
                  <p className="text-sm text-muted">{course.displayName}</p>
                </div>
                <ul className="divide-y divide-border">
                  {course.assets.map((asset) => (
                    <li key={asset.code}>
                      <LocaleLink
                        href={assetPath(asset.code)}
                        className="flex min-h-12 items-center gap-3 py-2 hover:bg-surface-muted"
                      >
                        {asset.progress.completed ? (
                          <CheckCircle2 aria-hidden className="size-5 shrink-0 text-primary-600" />
                        ) : asset.progress.percent > 0 ? (
                          <PlayCircle aria-hidden className="size-5 shrink-0 text-primary-400" />
                        ) : (
                          <Circle aria-hidden className="size-5 shrink-0 text-subtle" />
                        )}
                        <span className="flex-1 text-sm">{asset.title}</span>
                        <span className="text-xs text-muted">
                          {asset.progress.completed
                            ? t("Hoàn thành")
                            : asset.kind === "video"
                              ? t("Video {percent}%", { percent: asset.progress.percent })
                              : t("Đọc {percent}%", { percent: asset.progress.percent })}
                        </span>
                      </LocaleLink>
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-muted">
                  {!course.open
                    ? t("Cấp này đang chờ đánh giá thực hành. Bạn vẫn có thể học trước.")
                    : course.studyDone
                      ? t("Bạn đã hoàn thành phần học bắt buộc. Bài thi sẽ mở ở bản cập nhật tới.")
                      : t("Hoàn thành các học liệu bắt buộc để mở bài thi.")}
                </p>
              </Card>
            ))
          : null}
      </Container>
    </main>
  );
}
