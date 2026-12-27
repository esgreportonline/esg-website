"use client";

import { CheckCircle2, Circle, PlayCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Card, Container, LoadingRegion, Skeleton } from "@/components/ui";
import { EmailOtpForm, useSessionEmail } from "@/features/account";
import { LocaleLink, useT } from "@/features/locale";

import {
  CATALOG_PATH,
  CERTIFICATES_PATH,
  INDUSTRY_LABELS,
  LEVEL_INFO,
  assetPath,
  examPath,
  practicePath,
} from "../constants";
import { fetchExamOverview, fetchMyCourses } from "../services/learning.service";
import type { CourseView, ExamOverview } from "../types";
import { ExamStartDialog } from "./exam-start-dialog";

type State =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "failed" }
  | { kind: "ready"; released: boolean; courses: CourseView[]; exams: ExamOverview[] };

export function MyCoursesView() {
  const t = useT();
  const session = useSessionEmail();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [starting, setStarting] = useState<CourseView | null>(null);

  const fetchState = useCallback(async (): Promise<State> => {
    try {
      const result = await fetchMyCourses();
      if (result === null) {
        return { kind: "signed-out" };
      }
      const exams = result.courses.length === 0 ? [] : await fetchExamOverview();
      return { kind: "ready", released: result.released, courses: result.courses, exams };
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-bold text-primary-800">{t("Khóa học của tôi")}</h1>
          <LocaleLink href={CERTIFICATES_PATH} className="text-sm font-medium text-primary-700 underline">
            {t("Chứng nhận của tôi")}
          </LocaleLink>
        </div>
        {state.kind === "loading" ? (
          <LoadingRegion label={t("Đang tải...")}>
            <Skeleton className="h-40 w-full" />
          </LoadingRegion>
        ) : null}
        {state.kind === "ready" && session.email === null && !session.isChecking && state.courses.length > 0 ? (
          <p className="rounded-control bg-surface-muted p-3 text-sm text-muted">
            {t("Bạn chưa cần đăng nhập. Tiến độ đang được lưu trên thiết bị này; hãy xác nhận email khi tải chứng nhận để không bị mất.")}
          </p>
        ) : null}
        {state.kind === "signed-out" ? <EmailOtpForm
            idPrefix="my-courses"
            required
            onVerified={async () => {
              await session.refresh();
              await load();
            }}
          /> : null}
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
                        href={assetPath(asset.code, course.enrollmentId)}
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
                <ExamAction
                  course={course}
                  overview={state.exams.find((item) => item.enrollmentId === course.enrollmentId)}
                  onStart={() => setStarting(course)}
                />
              </Card>
            ))
          : null}
      </Container>
      {starting !== null ? <ExamStartDialog course={starting} onClose={() => setStarting(null)} /> : null}
    </main>
  );
}

function ExamAction({
  course,
  overview,
  onStart,
}: {
  course: CourseView;
  overview: ExamOverview | undefined;
  onStart: () => void;
}) {
  const t = useT();
  const state = overview?.state ?? "not_open";
  const linkClass =
    "inline-flex min-h-10 items-center rounded-control bg-primary-800 px-4 text-sm font-medium text-white hover:bg-primary-900";
  if (!course.open || state === "not_open") {
    return <p className="text-sm text-muted">{t("Cấp này chưa mở thi. Bạn vẫn có thể học trước.")}</p>;
  }
  if (state === "certified") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-primary-800">{t("Bạn đã được cấp chứng nhận cho cấp này.")}</p>
        <LocaleLink href={CERTIFICATES_PATH} className={linkClass}>
          {t("Xem và tải chứng nhận")}
        </LocaleLink>
      </div>
    );
  }
  if (state === "in_progress" && overview?.attemptId) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{t("Bạn đang có một bài thi chưa nộp.")}</p>
        <LocaleLink href={examPath(overview.attemptId)} className={linkClass}>
          {t("Tiếp tục làm bài")}
        </LocaleLink>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {overview?.last ? (
        <p className="text-sm text-muted">
          {t("Lần thi gần nhất: {score} điểm.", { score: overview.last.scoreTotal })}{" "}
          <LocaleLink href={examPath(overview.last.attemptId)} className="font-medium text-primary-700 underline">
            {t("Xem kết quả")}
          </LocaleLink>
        </p>
      ) : null}
      {state === "cooldown" && overview?.retryAt ? (
        <p className="text-sm text-muted">
          {t("Bạn có thể thi lại sau {time}.", { time: new Date(overview.retryAt).toLocaleString() })}
        </p>
      ) : state === "pending_practice" ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">{t("Đã đạt lý thuyết. Bước tiếp theo là bài thực hành.")}</p>
          <LocaleLink href={practicePath(course.enrollmentId)} className={linkClass}>
            {t("Làm bài thực hành")}
          </LocaleLink>
        </div>
      ) : (
        <button type="button" onClick={onStart} className={linkClass}>
          {overview?.last ? t("Thi lại") : t("Bắt đầu thi")}
        </button>
      )}
    </div>
  );
}
