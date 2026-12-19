"use client";

import { FileText, Link2, Paperclip, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button, Card, Container, Input, LoadingRegion, Skeleton, Textarea } from "@/components/ui";
import { LocaleLink, useLocale, useT } from "@/features/locale";
import { ApiError } from "@/lib/api-client";

import { levelLabel } from "../certificate/copy";
import { CERTIFICATES_PATH, INDUSTRY_LABELS, MY_COURSES_PATH } from "../constants";
import { SessionLostCard } from "./session-lost-card";
import {
  fetchPractice,
  fetchHasLearnerSession,
  practiceFileUrl,
  submitPractice,
  uploadPracticeFile,
} from "../services/learning.service";
import type { LearningIndustry, PracticeFile, PracticeOverview, PracticeSubmission } from "../types";

const MAX_LINKS = 5;
const MAX_FILES = 3;
const SUMMARY_MIN = 30;
const SUMMARY_MAX = 6000;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

type State =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "missing" }
  | { kind: "failed" }
  | { kind: "ready"; data: PracticeOverview };

const linkClass =
  "inline-flex min-h-10 items-center rounded-control bg-primary-800 px-4 text-sm font-medium text-white hover:bg-primary-900";

export function PracticeView({ enrollmentId }: { enrollmentId: string }) {
  const t = useT();
  const [state, setState] = useState<State>({ kind: "loading" });

  const fetchState = useCallback(async (): Promise<State> => {
    try {
      const data = await fetchPractice(enrollmentId);
      if (data !== null) {
        return { kind: "ready", data };
      }
      return (await fetchHasLearnerSession()) ? { kind: "missing" } : { kind: "signed-out" };
    } catch {
      return { kind: "failed" };
    }
  }, [enrollmentId]);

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
        <LocaleLink href={MY_COURSES_PATH} className="text-sm font-medium text-primary-700 underline">
          {t("Khóa học của tôi")}
        </LocaleLink>
        {state.kind === "loading" ? (
          <LoadingRegion label={t("Đang tải...")}>
            <Skeleton className="h-48 w-full" />
          </LoadingRegion>
        ) : null}
        {state.kind === "signed-out" ? <SessionLostCard idPrefix="practice" onVerified={load} /> : null}
        {state.kind === "missing" ? (
          <p role="alert" className="text-sm text-danger-600">
            {t("Không tìm thấy bài thực hành này.")}
          </p>
        ) : null}
        {state.kind === "failed" ? (
          <p role="alert" className="text-sm text-danger-600">
            {t("Không tải được bài thực hành. Vui lòng thử lại.")}
          </p>
        ) : null}
        {state.kind === "ready" ? <Content data={state.data} onChanged={load} /> : null}
      </Container>
    </main>
  );
}

function statusLabel(t: ReturnType<typeof useT>, status: PracticeSubmission["status"]): string {
  switch (status) {
    case "submitted":
      return t("Đang chờ chấm");
    case "approved":
      return t("Đạt");
    case "revision":
      return t("Cần chỉnh sửa");
    case "rejected":
      return t("Chưa đạt");
  }
}

function statusClass(status: PracticeSubmission["status"]): string {
  switch (status) {
    case "approved":
      return "bg-primary-50 text-primary-800";
    case "submitted":
      return "bg-surface-muted text-muted";
    default:
      return "bg-warning-50 text-warning-700";
  }
}

function Content({ data, onChanged }: { data: PracticeOverview; onChanged: () => Promise<void> }) {
  const t = useT();
  const locale = useLocale();
  const task = data.task;
  return (
    <>
      <div className="space-y-1">
        <h1 className="text-3xl font-bold text-primary-800">{t("Bài thực hành")}</h1>
        <p className="text-sm text-muted">
          {t("Cấp {level}: {name}", { level: data.level, name: levelLabel(locale, data.level, data.levelName) })}
          {data.industry === "general" ? "" : ` · ${t(INDUSTRY_LABELS[data.industry as Exclude<LearningIndustry, "general">])}`}
        </p>
      </div>
      {task ? (
        <Card className="space-y-4 p-5">
          <h2 className="text-xl font-semibold">{task.title}</h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted">{t("Sản phẩm cần nộp")}</dt>
              <dd className="whitespace-pre-line font-medium">{task.deliverables}</dd>
            </div>
            {task.format ? (
              <div>
                <dt className="text-xs text-muted">{t("Hình thức")}</dt>
                <dd className="font-medium">{task.format}</dd>
              </div>
            ) : null}
            {task.condition ? (
              <div>
                <dt className="text-xs text-muted">{t("Lưu ý khi làm bài")}</dt>
                <dd className="font-medium">{task.condition}</dd>
              </div>
            ) : null}
          </dl>
          <div>
            <h3 className="mb-2 text-sm font-semibold">{t("Tiêu chí chấm")}</h3>
            <ul className="divide-y divide-border rounded-control border border-border text-sm">
              {task.criteria.map((criterion) => (
                <li key={criterion.code} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-start sm:gap-4">
                  <div className="flex-1">
                    <p className="font-medium">
                      {criterion.title}
                      {criterion.required ? <span className="ml-2 text-xs text-primary-700">{t("Bắt buộc")}</span> : null}
                    </p>
                    {criterion.description ? <p className="text-muted">{criterion.description}</p> : null}
                  </div>
                  <span className="shrink-0 text-xs font-medium text-muted">{criterion.weight}%</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">
              {t("Mỗi tiêu chí chấm từ 0 đến 4. Đạt khi tổng từ {pass}/100 và mọi tiêu chí bắt buộc từ {min}/4 trở lên.", {
                pass: data.passScore,
                min: data.requiredMin,
              })}
            </p>
          </div>
        </Card>
      ) : null}
      {data.state === "certified" ? (
        <Card className="flex flex-wrap items-center justify-between gap-2 p-5">
          <p className="text-sm font-medium text-primary-800">{t("Bạn đã được cấp chứng nhận cho cấp này.")}</p>
          <LocaleLink href={CERTIFICATES_PATH} className={linkClass}>
            {t("Xem và tải chứng nhận")}
          </LocaleLink>
        </Card>
      ) : null}
      {data.state === "theory_required" ? (
        <Card className="flex flex-wrap items-center justify-between gap-2 p-5">
          <p className="text-sm text-muted">{t("Bạn cần đạt bài thi lý thuyết của cấp này trước khi nộp bài thực hành.")}</p>
          <LocaleLink href={MY_COURSES_PATH} className={linkClass}>
            {t("Khóa học của tôi")}
          </LocaleLink>
        </Card>
      ) : null}
      {data.state === "waiting" ? (
        <Card className="p-5">
          <p className="text-sm font-medium">{t("Bài của bạn đã được nộp và đang chờ chấm. Kết quả sẽ hiển thị tại trang này và gửi qua email nếu bạn đã xác nhận email.")}</p>
        </Card>
      ) : null}
      {data.state === "can_submit" && task ? <SubmitForm data={data} onDone={onChanged} /> : null}
      {data.submissions.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("Lịch sử nộp bài")}</h2>
          {data.submissions.map((submission) => (
            <SubmissionCard key={submission.id} submission={submission} />
          ))}
        </section>
      ) : null}
    </>
  );
}

function SubmissionCard({ submission }: { submission: PracticeSubmission }) {
  const t = useT();
  const review = submission.review;
  return (
    <Card className="space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          {t("Lần nộp {round}", { round: submission.round })} · {new Date(submission.submittedAt).toLocaleString()}
        </p>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${statusClass(submission.status)}`}>
          {statusLabel(t, submission.status)}
          {review ? ` · ${review.scorePercent}/100` : ""}
        </span>
      </div>
      <p className="whitespace-pre-line break-words text-sm">{submission.summary}</p>
      {submission.links.length > 0 || submission.files.length > 0 ? (
        <ul className="space-y-1 text-sm">
          {submission.links.map((link) => (
            <li key={link} className="flex items-center gap-2">
              <Link2 aria-hidden className="size-4 shrink-0 text-muted" />
              <a href={link} target="_blank" rel="noreferrer noopener" className="break-all text-primary-700 underline">
                {link}
              </a>
            </li>
          ))}
          {submission.files.map((file) => (
            <li key={file.id} className="flex items-center gap-2">
              <FileText aria-hidden className="size-4 shrink-0 text-muted" />
              <a href={practiceFileUrl(submission.id, file.id)} className="break-all text-primary-700 underline">
                {file.name ?? file.id}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {review ? (
        <div className="space-y-2 rounded-control bg-surface-muted p-3 text-sm">
          {review.comment ? (
            <p>
              <span className="font-semibold">{t("Nhận xét của người chấm:")}</span> {review.comment}
            </p>
          ) : null}
          <ul className="grid gap-1 sm:grid-cols-2">
            {review.scores.map((row) => (
              <li key={row.code} className="flex items-center justify-between gap-2">
                <span>{row.title}</span>
                <span className="font-medium">{row.score}/4</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}

function SubmitForm({ data, onDone }: { data: PracticeOverview; onDone: () => Promise<void> }) {
  const t = useT();
  const locale = useLocale();
  const [summary, setSummary] = useState("");
  const [links, setLinks] = useState<string[]>([""]);
  const [attached, setAttached] = useState<PracticeFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const retry = data.submissions.length > 0;

  async function pick(list: FileList | null) {
    if (list === null || list.length === 0) {
      return;
    }
    setError(null);
    setUploading(true);
    try {
      for (const file of Array.from(list)) {
        if (attached.length >= MAX_FILES) {
          setError(t("Chỉ đính kèm tối đa {max} tệp.", { max: MAX_FILES }));
          break;
        }
        if (file.size > MAX_FILE_BYTES) {
          setError(t("Tệp không được lớn hơn 10 MB."));
          continue;
        }
        const stored = await uploadPracticeFile(file);
        setAttached((current) => [...current, stored]);
      }
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : t("Không tải được tệp. Vui lòng thử lại."));
    } finally {
      setUploading(false);
      if (input.current) {
        input.current.value = "";
      }
    }
  }

  async function submit() {
    setError(null);
    if (summary.trim().length < SUMMARY_MIN) {
      setError(t("Phần mô tả cần ít nhất {min} ký tự.", { min: SUMMARY_MIN }));
      return;
    }
    const cleanLinks = links.map((link) => link.trim()).filter((link) => link !== "");
    if (cleanLinks.some((link) => !link.startsWith("https://"))) {
      setError(t("Liên kết phải bắt đầu bằng https://"));
      return;
    }
    if (cleanLinks.length === 0 && attached.length === 0) {
      setError(t("Cần đính kèm ít nhất một tệp hoặc một liên kết."));
      return;
    }
    setBusy(true);
    try {
      await submitPractice({
        enrollmentId: data.enrollmentId,
        summary: summary.trim(),
        links: cleanLinks,
        fileIds: attached.map((file) => file.id),
        locale,
      });
      await onDone();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : t("Không nộp được bài. Vui lòng thử lại."));
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4 p-5">
      <h2 className="text-lg font-semibold">{retry ? t("Nộp lại bài thực hành") : t("Nộp bài thực hành")}</h2>
      <div className="space-y-1">
        <label htmlFor="practice-summary" className="text-sm font-medium">
          {t("Mô tả bài làm")}
        </label>
        <Textarea
          id="practice-summary"
          value={summary}
          maxLength={SUMMARY_MAX}
          rows={7}
          placeholder={t("Nêu bạn đã làm gì, dùng dữ liệu nào, kết quả và các điểm cần lưu ý.")}
          onChange={(event) => setSummary(event.target.value)}
        />
        <p className="text-right text-xs text-muted">
          {summary.length}/{SUMMARY_MAX}
        </p>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">{t("Liên kết sản phẩm (https)")}</p>
        {links.map((link, index) => (
          <div key={index} className="flex gap-2">
            <Input
              aria-label={t("Liên kết {n}", { n: index + 1 })}
              value={link}
              maxLength={500}
              inputMode="url"
              placeholder="https://"
              onChange={(event) => setLinks((current) => current.map((item, i) => (i === index ? event.target.value : item)))}
            />
            {links.length > 1 ? (
              <button
                type="button"
                aria-label={t("Xóa liên kết")}
                onClick={() => setLinks((current) => current.filter((_, i) => i !== index))}
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-control border border-border hover:bg-surface-muted"
              >
                <Trash2 aria-hidden className="size-4" />
              </button>
            ) : null}
          </div>
        ))}
        {links.length < MAX_LINKS ? (
          <button
            type="button"
            onClick={() => setLinks((current) => [...current, ""])}
            className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary-700"
          >
            <Plus aria-hidden className="size-4" />
            {t("Thêm liên kết")}
          </button>
        ) : null}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">{t("Tệp đính kèm (PDF, Word, PNG, JPG; tối đa {max} tệp, mỗi tệp 10 MB)", { max: MAX_FILES })}</p>
        {attached.map((file) => (
          <div key={file.id} className="flex items-center justify-between gap-2 rounded-control border border-border px-3 py-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <Paperclip aria-hidden className="size-4 shrink-0 text-muted" />
              <span className="truncate">{file.name ?? file.id}</span>
            </span>
            <button
              type="button"
              aria-label={t("Gỡ tệp")}
              onClick={() => setAttached((current) => current.filter((item) => item.id !== file.id))}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-control hover:bg-surface-muted"
            >
              <Trash2 aria-hidden className="size-4" />
            </button>
          </div>
        ))}
        <input
          ref={input}
          type="file"
          multiple
          className="sr-only"
          id="practice-file"
          accept=".pdf,.docx,.png,.jpg,.jpeg,.webp"
          onChange={(event) => void pick(event.target.files)}
        />
        {attached.length < MAX_FILES ? (
          <Button
            type="button"
            variant="secondary"
            loading={uploading}
            leadingIcon={<Paperclip aria-hidden className="size-4" />}
            onClick={() => input.current?.click()}
          >
            {t("Chọn tệp")}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger-600">
          {error}
        </p>
      ) : null}
      <Button type="button" loading={busy} disabled={uploading} onClick={() => void submit()}>
        {t("Nộp bài")}
      </Button>
    </Card>
  );
}
