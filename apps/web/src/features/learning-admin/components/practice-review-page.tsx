"use client";

import { FileText, Link2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Button, Select, Textarea } from "@/components/ui";
import { Badge } from "@/features/backoffice/components/badge";
import { PageHeader } from "@/features/backoffice/components/page-header";
import { LoadError, Loading } from "@/features/backoffice/components/states";
import { useNotify } from "@/features/backoffice/components/toast";
import { ApiError, sendJson } from "@/features/backoffice/lib/api";
import { formatDateTime } from "@/features/backoffice/lib/dates";
import { useResource } from "@/features/backoffice/lib/use-resource";

import { PRACTICE_STATUS_LABELS, PRACTICE_STATUS_TONES, type PracticeDetailData } from "../types";

const PASS = 80;
const REQUIRED_MIN = 2;

function percentOf(criteria: { code: string; weight: number }[], scores: Record<string, number>): number {
  const total = criteria.reduce((sum, item) => sum + item.weight, 0);
  const earned = criteria.reduce((sum, item) => sum + (item.weight * (scores[item.code] ?? 0)) / 4, 0);
  return total <= 0 ? 0 : Math.round(((earned * 100) / total) * 10) / 10;
}

export function PracticeReviewPage({ id }: { id: string }) {
  const resource = useResource<PracticeDetailData>(`/admin/learning/practice/${id}`);
  const detail = resource.data;
  return (
    <div className="space-y-4">
      <PageHeader
        title="Chấm bài thực hành"
        back={{ href: "/quan-tri/hoc-tap/thuc-hanh", label: "Hàng đợi chấm bài" }}
      />
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.loading && !detail ? <Loading rows={4} /> : null}
      {detail ? <Body key={detail.id + detail.status} detail={detail} reload={resource.reload} /> : null}
    </div>
  );
}

function Body({ detail, reload }: { detail: PracticeDetailData; reload: () => void }) {
  const notify = useNotify();
  const criteria = useMemo(() => detail.task?.criteria ?? [], [detail.task]);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [comment, setComment] = useState("");
  const [decision, setDecision] = useState("approved");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editable = detail.status === "submitted" && detail.task !== null;
  const complete = criteria.every((item) => scores[item.code] !== undefined);
  const percent = percentOf(criteria, scores);
  const requiredMet = criteria.every((item) => !item.required || (scores[item.code] ?? 0) >= REQUIRED_MIN);
  const passes = complete && percent >= PASS && requiredMet;

  async function submit() {
    setError(null);
    if (!complete) {
      setError("Cần chấm đủ mọi tiêu chí.");
      return;
    }
    if (decision === "approved" && !passes) {
      setError(`Chưa đủ điều kiện duyệt: cần từ ${PASS}/100 và mọi tiêu chí bắt buộc từ ${REQUIRED_MIN}/4.`);
      return;
    }
    if (decision !== "approved" && comment.trim().length < 10) {
      setError("Cần nhận xét cho người học (ít nhất 10 ký tự).");
      return;
    }
    setBusy(true);
    try {
      const result = (await sendJson("POST", `/admin/learning/practice/${detail.id}/review`, {
        scores: criteria.map((item) => ({ code: item.code, score: scores[item.code] ?? 0, comment: notes[item.code] ?? "" })),
        comment: comment.trim(),
        decision,
      })) as { credentialId: string | null } | null;
      notify(result?.credentialId ? `Đã duyệt và cấp chứng nhận ${result.credentialId}.` : "Đã lưu kết quả chấm.");
      reload();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Không lưu được kết quả chấm.");
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="space-y-4 rounded-control border border-border bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">{detail.recipientName}</h2>
            <p className="text-sm text-muted">{detail.email}</p>
          </div>
          <Badge tone={PRACTICE_STATUS_TONES[detail.status]}>{PRACTICE_STATUS_LABELS[detail.status]}</Badge>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">Cấp</dt>
            <dd className="font-medium">
              Level {detail.level} · {detail.levelName}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Bài</dt>
            <dd className="font-medium">
              {detail.taskCode} · {detail.taskTitle}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Lần nộp</dt>
            <dd className="font-medium">
              {detail.round} · {formatDateTime(detail.submittedAt)}
            </dd>
          </div>
          {detail.task ? (
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted">Sản phẩm cần nộp</dt>
              <dd className="whitespace-pre-line">{detail.task.deliverables}</dd>
            </div>
          ) : null}
        </dl>
        <div>
          <h3 className="mb-1 text-sm font-semibold">Mô tả của người học</h3>
          <p className="whitespace-pre-line break-words text-sm">{detail.summary}</p>
        </div>
        {detail.links.length > 0 || detail.files.length > 0 ? (
          <ul className="space-y-1 text-sm">
            {detail.links.map((link) => (
              <li key={link} className="flex items-center gap-2">
                <Link2 aria-hidden className="size-4 shrink-0 text-muted" />
                <a href={link} target="_blank" rel="noreferrer noopener" className="break-all text-primary-700 underline">
                  {link}
                </a>
              </li>
            ))}
            {detail.files.map((file) => (
              <li key={file.id} className="flex items-center gap-2">
                <FileText aria-hidden className="size-4 shrink-0 text-muted" />
                <a
                  href={`/api/v1/admin/learning/practice/${detail.id}/files/${file.id}`}
                  className="break-all text-primary-700 underline"
                >
                  {file.name ?? file.id}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        {detail.history.length > 1 ? (
          <div>
            <h3 className="mb-1 text-sm font-semibold">Các lần nộp của lượt thi này</h3>
            <ul className="space-y-1 text-sm">
              {detail.history.map((item) => (
                <li key={item.id}>
                  {item.id === detail.id ? (
                    <span className="font-medium">Lần {item.round} (đang xem)</span>
                  ) : (
                    <Link href={`/quan-tri/hoc-tap/thuc-hanh/${item.id}`} className="text-primary-700 underline">
                      Lần {item.round}
                    </Link>
                  )}{" "}
                  · {PRACTICE_STATUS_LABELS[item.status]}
                  {item.scorePercent !== null ? ` · ${item.scorePercent}/100` : ""}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
      <section className="space-y-4 rounded-control border border-border bg-surface p-4">
        <h2 className="text-lg font-semibold">Rubric chấm điểm</h2>
        {detail.task === null ? (
          <p className="text-sm text-danger-600">Phiên bản nội dung hiện tại không còn bài thực hành này nên chưa chấm được.</p>
        ) : null}
        {detail.review && !editable ? (
          <div className="space-y-2 text-sm">
            <p>
              Điểm {detail.review.scorePercent}/100 · {detail.review.reviewerName} · {formatDateTime(detail.review.reviewedAt)}
            </p>
            <ul className="space-y-1">
              {detail.review.scores.map((row) => (
                <li key={row.code} className="flex justify-between gap-2">
                  <span>
                    {row.title} ({row.weight}%){row.required ? " *" : ""}
                  </span>
                  <span className="font-medium">{row.score}/4</span>
                </li>
              ))}
            </ul>
            {detail.review.comment ? <p className="whitespace-pre-line">{detail.review.comment}</p> : null}
          </div>
        ) : null}
        {editable ? (
          <>
            <ul className="space-y-3">
              {criteria.map((item) => (
                <li key={item.code} className="space-y-1 rounded-control border border-border p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium">
                      {item.title}
                      {item.required ? <span className="ml-2 text-xs text-primary-700">Bắt buộc từ {REQUIRED_MIN}/4</span> : null}
                    </p>
                    <span className="shrink-0 text-xs text-muted">{item.weight}%</span>
                  </div>
                  {item.description ? <p className="text-xs text-muted">{item.description}</p> : null}
                  <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={item.title}>
                    {[0, 1, 2, 3, 4].map((value) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={scores[item.code] === value}
                        onClick={() => setScores((current) => ({ ...current, [item.code]: value }))}
                        className={`size-10 rounded-control border text-sm font-semibold ${scores[item.code] === value ? "border-primary-700 bg-primary-800 text-white" : "border-border hover:bg-surface-muted"}`}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                  <Textarea
                    aria-label={`Ghi chú cho ${item.title}`}
                    rows={1}
                    className="min-h-12"
                    maxLength={500}
                    placeholder="Ghi chú (không bắt buộc)"
                    value={notes[item.code] ?? ""}
                    onChange={(event) => setNotes((current) => ({ ...current, [item.code]: event.target.value }))}
                  />
                </li>
              ))}
            </ul>
            <p className="text-sm font-medium" aria-live="polite">
              Tổng điểm: {percent}/100 ·{" "}
              {!complete ? "chưa chấm đủ" : passes ? "đủ điều kiện duyệt" : requiredMet ? `chưa đủ ${PASS} điểm` : "có tiêu chí bắt buộc dưới mức"}
            </p>
            <div className="space-y-1">
              <label htmlFor="decision" className="text-sm font-medium">
                Quyết định
              </label>
              <Select
                id="decision"
                value={decision}
                placeholder="Chọn quyết định"
                options={[
                  { value: "approved", label: "Duyệt đạt và cấp chứng nhận" },
                  { value: "revision", label: "Yêu cầu chỉnh sửa, cho nộp lại" },
                  { value: "rejected", label: "Chưa đạt, cho nộp lại" },
                ]}
                onChange={(event) => setDecision(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="review-comment" className="text-sm font-medium">
                Nhận xét gửi người học
              </label>
              <Textarea
                id="review-comment"
                rows={4}
                maxLength={2000}
                value={comment}
                placeholder={decision === "approved" ? "Không bắt buộc" : "Bắt buộc, ít nhất 10 ký tự"}
                onChange={(event) => setComment(event.target.value)}
              />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-danger-600">
                {error}
              </p>
            ) : null}
            <Button loading={busy} onClick={() => void submit()}>
              Lưu kết quả chấm
            </Button>
            <p className="text-xs text-muted">Người học nhận email kết quả. Kết quả chấm không sửa được sau khi lưu.</p>
          </>
        ) : null}
      </section>
    </div>
  );
}
