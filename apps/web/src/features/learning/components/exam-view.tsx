"use client";

import { CheckCircle2, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button, Card, Container, LoadingRegion, Modal, Skeleton } from "@/components/ui";
import { LocaleLink, useLocale, useT } from "@/features/locale";
import { ApiError } from "@/lib/api-client";

import { gradeLabel } from "../certificate/copy";
import { localizedFileUrl } from "../lib/asset-url";
import { CATALOG_PATH, CERTIFICATES_PATH, DOMAIN_LABELS, MY_COURSES_PATH, verifyPath } from "../constants";
import { fetchAttempt, fetchHasLearnerSession, saveAnswers, submitAttempt } from "../services/learning.service";
import { SessionLostCard } from "./session-lost-card";
import { ZoomableImage } from "./zoomable-image";
import type { AttemptView, ResultView } from "../types";

type State =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "missing" }
  | { kind: "failed" }
  | { kind: "ready"; attempt: AttemptView };

function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export function ExamView({ attemptId }: { attemptId: string }) {
  const t = useT();
  const [state, setState] = useState<State>({ kind: "loading" });

  const fetchState = useCallback(async (): Promise<State> => {
    try {
      if (!(await fetchHasLearnerSession())) {
        return { kind: "signed-out" };
      }
      const attempt = await fetchAttempt(attemptId);
      return attempt === null ? { kind: "missing" } : { kind: "ready", attempt };
    } catch {
      return { kind: "failed" };
    }
  }, [attemptId]);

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
        {state.kind === "loading" ? (
          <LoadingRegion label={t("Đang tải...")}>
            <Skeleton className="h-64 w-full" />
          </LoadingRegion>
        ) : null}
        {state.kind === "signed-out" ? <SessionLostCard idPrefix="exam" onVerified={load} /> : null}
        {state.kind === "missing" ? (
          <Card className="p-6 text-center">
            <p className="text-sm font-medium">{t("Không tìm thấy bài thi này.")}</p>
            <LocaleLink href={MY_COURSES_PATH} className="mt-3 inline-block text-sm font-medium text-primary-700 underline">
              {t("Khóa học của tôi")}
            </LocaleLink>
          </Card>
        ) : null}
        {state.kind === "failed" ? (
          <p role="alert" className="text-sm text-danger-600">
            {t("Không tải được bài thi. Vui lòng thử lại.")}
          </p>
        ) : null}
        {state.kind === "ready" && state.attempt.result !== null ? (
          <ResultPanel result={state.attempt.result} />
        ) : null}
        {state.kind === "ready" && state.attempt.result === null ? (
          <Runner initial={state.attempt} onDone={(attempt) => setState({ kind: "ready", attempt })} />
        ) : null}
      </Container>
    </main>
  );
}

function Runner({ initial, onDone }: { initial: AttemptView; onDone: (attempt: AttemptView) => void }) {
  const locale = useLocale();
  const t = useT();
  const [answers, setAnswers] = useState<Record<string, number[]>>(initial.answers);
  const [index, setIndex] = useState(0);
  const [offset] = useState(() => Date.parse(initial.serverNow) - Date.now());
  const deadline = useMemo(() => Date.parse(initial.deadlineAt), [initial.deadlineAt]);
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, Math.round((deadline - Date.parse(initial.serverNow)) / 1000)),
  );
  const [saveState, setSaveState] = useState<"saved" | "saving" | "retry">("saved");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(new Set<string>());
  const timer = useRef<number | null>(null);
  const answersRef = useRef(answers);
  const submittedRef = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const flush = useCallback(async () => {
    if (pending.current.size === 0 || submittedRef.current) {
      return;
    }
    const codes = [...pending.current];
    pending.current.clear();
    setSaveState("saving");
    try {
      await saveAnswers(
        initial.id,
        codes.map((code) => ({ code, selected: answersRef.current[code] ?? [] })),
      );
      setSaveState(pending.current.size === 0 ? "saved" : "saving");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        return;
      }
      codes.forEach((code) => pending.current.add(code));
      setSaveState("retry");
      timer.current = window.setTimeout(() => void flushRef.current(), 5000);
    }
  }, [initial.id]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const submit = useCallback(async () => {
    if (submittedRef.current) {
      return;
    }
    submittedRef.current = true;
    setSubmitting(true);
    setError(null);
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
    }
    const payload = Object.entries(answersRef.current).map(([code, selected]) => ({ code, selected }));
    try {
      onDone(await submitAttempt(initial.id, payload));
    } catch {
      submittedRef.current = false;
      setSubmitting(false);
      setError(t("Chưa nộp được bài. Kiểm tra kết nối rồi thử lại."));
    }
  }, [initial.id, onDone, t]);

  useEffect(() => {
    const tick = window.setInterval(() => {
      const left = Math.max(0, Math.round((deadline - (Date.now() + offset)) / 1000));
      setRemaining(left);
      if (left <= 0) {
        void submit();
      }
    }, 1000);
    return () => window.clearInterval(tick);
  }, [deadline, offset, submit]);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (!submittedRef.current) {
        event.preventDefault();
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  useEffect(
    () => () => {
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
      }
    },
    [],
  );

  const upcoming = initial.questions[index + 1]?.asset ?? null;
  useEffect(() => {
    if (upcoming !== null && upcoming.kind === "image") {
      const preload = new window.Image();
      preload.src = localizedFileUrl(upcoming.fileUrl, locale);
    }
  }, [upcoming, locale]);

  const question = initial.questions[index];
  const answered = initial.questions.filter((item) => (answers[item.code]?.length ?? 0) > 0).length;

  function choose(optionIndex: number) {
    if (question === undefined || submitting) {
      return;
    }
    const current = answers[question.code] ?? [];
    let next: number[];
    if (question.multi) {
      next = current.includes(optionIndex) ? current.filter((value) => value !== optionIndex) : [...current, optionIndex];
    } else {
      next = [optionIndex];
    }
    setAnswers({ ...answers, [question.code]: next });
    pending.current.add(question.code);
    setSaveState("saving");
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
    }
    timer.current = window.setTimeout(() => void flush(), 700);
  }

  if (question === undefined) {
    return null;
  }
  const low = remaining <= 300;
  const selected = answers[question.code] ?? [];

  return (
    <>
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 sm:mx-0 sm:rounded-control sm:border">
        <div>
          <p className="text-sm font-semibold text-primary-800">
            {t("Câu {current}/{total}", { current: index + 1, total: initial.questions.length })}
          </p>
          <p className="text-xs text-muted">{t("Đã trả lời {answered}/{total}", { answered, total: initial.questions.length })}</p>
        </div>
        <p
          role="timer"
          aria-label={t("Thời gian còn lại")}
          className={`inline-flex items-center gap-2 rounded-control px-3 py-1.5 text-lg font-bold tabular-nums ${low ? "bg-danger-50 text-danger-600" : "bg-primary-50 text-primary-800"}`}
        >
          <Clock aria-hidden className="size-4" />
          {formatClock(remaining)}
        </p>
      </div>

      <Card className="space-y-4 p-5">
        {question.asset !== null ? (
          question.asset.kind === "image" ? (
            <ZoomableImage
              key={localizedFileUrl(question.asset.fileUrl, locale)}
              src={localizedFileUrl(question.asset.fileUrl, locale)}
              alt={t("Hình của câu hỏi")}
              frameClass="h-[45vh] sm:h-[50vh]"
            />
          ) : (
            <video key={localizedFileUrl(question.asset.fileUrl, locale)} src={localizedFileUrl(question.asset.fileUrl, locale)} controls controlsList="nodownload" preload="auto" className="max-h-80 w-full rounded-control bg-black" />
          )
        ) : null}
        <h1 className="text-lg font-semibold leading-snug">{question.prompt}</h1>
        <p className="text-xs text-muted">
          {question.multi ? t("Chọn tất cả đáp án đúng.") : t("Chọn một đáp án.")}
        </p>
        <ul className="space-y-2" role={question.multi ? "group" : "radiogroup"} aria-label={question.prompt}>
          {question.options.map((option, optionIndex) => {
            const checked = selected.includes(optionIndex);
            return (
              <li key={`${question.code}-${optionIndex}`}>
                <label
                  className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-control border p-3 text-sm ${checked ? "border-primary-600 bg-primary-50" : "border-border hover:bg-surface-muted"}`}
                >
                  <input
                    type={question.multi ? "checkbox" : "radio"}
                    name={question.code}
                    checked={checked}
                    onChange={() => choose(optionIndex)}
                    className="mt-0.5 size-4 shrink-0 accent-primary-700"
                  />
                  <span>{option}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="flex items-center justify-between gap-2">
        <Button variant="secondary" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0} leadingIcon={<ChevronLeft aria-hidden className="size-4" />}>
          {t("Câu trước")}
        </Button>
        <p aria-live="polite" className="text-xs text-muted">
          {saveState === "saved" ? t("Đã lưu") : saveState === "saving" ? t("Đang lưu...") : t("Chưa lưu được, đang thử lại")}
        </p>
        {index < initial.questions.length - 1 ? (
          <Button onClick={() => setIndex(index + 1)} trailingIcon={<ChevronRight aria-hidden className="size-4" />}>
            {t("Câu tiếp")}
          </Button>
        ) : (
          <Button onClick={() => setConfirming(true)}>{t("Nộp bài")}</Button>
        )}
      </div>

      <Card className="space-y-3 p-4">
        <p className="text-sm font-medium">{t("Danh sách câu hỏi")}</p>
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
          {initial.questions.map((item, position) => {
            const done = (answers[item.code]?.length ?? 0) > 0;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => setIndex(position)}
                aria-label={t("Câu {current}", { current: position + 1 })}
                aria-current={position === index ? "step" : undefined}
                className={`min-h-10 rounded-control border text-sm font-medium ${position === index ? "border-primary-800 ring-2 ring-primary-300" : "border-border"} ${done ? "bg-primary-700 text-white" : "bg-surface"}`}
              >
                {position + 1}
              </button>
            );
          })}
        </div>
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          {t("Nộp bài")}
        </Button>
        {error ? (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        ) : null}
      </Card>

      {confirming ? (
        <Modal title={t("Nộp bài thi?")} onClose={() => setConfirming(false)} dismissible={!submitting} size="sm">
          <div className="space-y-4">
            <p className="text-sm">
              {answered < initial.questions.length
                ? t("Bạn còn {count} câu chưa trả lời. Sau khi nộp sẽ không sửa được.", {
                    count: initial.questions.length - answered,
                  })
                : t("Sau khi nộp sẽ không sửa được bài.")}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirming(false)} disabled={submitting}>
                {t("Làm tiếp")}
              </Button>
              <Button onClick={() => void submit()} loading={submitting}>
                {t("Nộp bài")}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

function ResultPanel({ result }: { result: ResultView }) {
  const t = useT();
  const locale = useLocale();
  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-6 text-center">
        <p className={`text-sm font-semibold ${result.passedTheory ? "text-primary-700" : "text-danger-600"}`}>
          {result.passedTheory ? t("Bạn đã đạt bài thi") : t("Bạn chưa đạt bài thi")}
        </p>
        <p className="text-5xl font-bold text-primary-800">{result.scoreTotal}</p>
        <p className="text-sm text-muted">{t("trên 100 điểm · {grade}", { grade: gradeLabel(locale, result.grade) })}</p>
        <dl className="mx-auto grid max-w-md grid-cols-3 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted">{t("Nội dung ESG")}</dt>
            <dd className="font-semibold">{result.scoreEsg}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t("Cách dùng nền tảng")}</dt>
            <dd className="font-semibold">{result.scorePlatform}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t("Số câu đúng")}</dt>
            <dd className="font-semibold">
              {result.correct}/{result.total}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-muted">
          {t("Điều kiện đạt: tổng điểm từ 80 và phần “Cách dùng nền tảng” cũng từ 80.")}
        </p>
      </Card>

      {result.credentialId !== null ? (
        <Card className="flex flex-col items-start gap-3 border-primary-300 bg-primary-50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-700" />
            <div>
              <p className="text-sm font-semibold text-primary-800">{t("Chứng nhận đã được cấp")}</p>
              <p className="text-xs text-muted">{result.credentialId}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <LocaleLink
              href={CERTIFICATES_PATH}
              className="inline-flex min-h-10 items-center rounded-control bg-primary-800 px-4 text-sm font-medium text-white hover:bg-primary-900"
            >
              {t("Xem và tải chứng nhận")}
            </LocaleLink>
            <LocaleLink
              href={verifyPath(result.credentialId)}
              className="inline-flex min-h-10 items-center rounded-control border border-border px-4 text-sm font-medium hover:bg-surface"
            >
              {t("Trang xác minh")}
            </LocaleLink>
          </div>
        </Card>
      ) : null}

      {result.pendingPractice ? (
        <Card className="p-5 text-sm">{t("Bạn đã đạt phần lý thuyết. Chứng nhận sẽ được cấp sau khi hoàn thành đánh giá thực hành.")}</Card>
      ) : null}

      <Card className="space-y-3 p-5">
        <h2 className="text-base font-semibold">{t("Điểm theo nhóm năng lực")}</h2>
        <ul className="space-y-2">
          {result.domains.map((domain) => (
            <li key={domain.domain} className="flex items-center gap-3 text-sm">
              <span className="w-48 shrink-0">{t(DOMAIN_LABELS[domain.domain] ?? domain.domain)}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
                <span className="block h-full bg-primary-600" style={{ width: `${domain.score ?? 0}%` }} />
              </span>
              <span className="w-16 shrink-0 whitespace-nowrap text-right font-medium">{domain.score === null ? t("Chưa có") : domain.score}</span>
            </li>
          ))}
        </ul>
      </Card>

      {result.reviewTopics.length > 0 ? (
        <Card className="space-y-3 p-5">
          <h2 className="text-base font-semibold">{t("Nên ôn lại")}</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {result.reviewTopics.map((topic) => (
              <li key={topic}>{topic}</li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <LocaleLink
          href={MY_COURSES_PATH}
          className="inline-flex min-h-10 items-center rounded-control bg-primary-800 px-4 text-sm font-medium text-white hover:bg-primary-900"
        >
          {t("Khóa học của tôi")}
        </LocaleLink>
        <LocaleLink
          href={CATALOG_PATH}
          className="inline-flex min-h-10 items-center rounded-control border border-border px-4 text-sm font-medium hover:bg-surface"
        >
          {t("Các cấp chứng nhận")}
        </LocaleLink>
      </div>
    </div>
  );
}
