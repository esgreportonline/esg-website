"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button, Input, Select } from "@/components/ui";
import { Badge } from "@/features/backoffice/components/badge";
import { DataTable } from "@/features/backoffice/components/data-table";
import { PageHeader } from "@/features/backoffice/components/page-header";
import { LoadError, Loading, Notice } from "@/features/backoffice/components/states";
import { withQuery } from "@/features/backoffice/lib/api";
import { formatDateTime } from "@/features/backoffice/lib/dates";
import { useResource } from "@/features/backoffice/lib/use-resource";

import { PRACTICE_STATUS_LABELS, PRACTICE_STATUS_TONES, type PracticeQueueRow, type PracticeStatus } from "../types";

export function PracticeQueuePage() {
  const [status, setStatus] = useState<string>("submitted");
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  const resource = useResource<{ items: PracticeQueueRow[]; counts: Record<PracticeStatus, number> }>(
    withQuery("/admin/learning/practice", { status: status === "" ? undefined : status, q: q === "" ? undefined : q }),
  );
  const items = resource.data?.items ?? [];
  const counts = resource.data?.counts;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Chấm bài thực hành"
        description="Bài nộp của Level 2 đến 5 sau khi người học đã đạt lý thuyết. Bài chờ chấm cũ nhất hiển thị trước. Duyệt đạt thì chứng nhận được cấp ngay."
        actions={
          <Link
            href="/quan-tri/hoc-tap"
            className="inline-flex min-h-10 items-center rounded-control border border-border px-4 text-sm font-medium hover:bg-surface-muted"
          >
            Quay lại nội dung học
          </Link>
        }
      />
      {counts ? (
        <div className="flex flex-wrap gap-2 text-sm">
          {(Object.keys(PRACTICE_STATUS_LABELS) as PracticeStatus[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatus(key)}
              className={`min-h-10 rounded-control border px-3 font-medium ${status === key ? "border-primary-700 bg-primary-50 text-primary-900" : "border-border hover:bg-surface-muted"}`}
            >
              {PRACTICE_STATUS_LABELS[key]}: {counts[key]}
            </button>
          ))}
        </div>
      ) : null}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setQ(draft.trim());
        }}
      >
        <div className="w-full max-w-sm">
          <Input
            aria-label="Tìm theo email, tên hoặc mã bài"
            placeholder="Email, tên người nộp hoặc mã bài"
            value={draft}
            maxLength={80}
            onChange={(event) => setDraft(event.target.value)}
          />
        </div>
        <div className="w-44">
          <Select
            aria-label="Trạng thái"
            value={status}
            placeholder="Mọi trạng thái"
            options={(Object.keys(PRACTICE_STATUS_LABELS) as PracticeStatus[]).map((key) => ({
              value: key,
              label: PRACTICE_STATUS_LABELS[key],
            }))}
            onChange={(event) => setStatus(event.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" leadingIcon={<Search aria-hidden className="size-4" />}>
          Tìm
        </Button>
      </form>
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.loading && !resource.data ? <Loading rows={4} /> : null}
      {resource.data && items.length === 0 ? <Notice>Không có bài nộp nào khớp.</Notice> : null}
      {items.length > 0 ? (
        <DataTable
          label="Bài thực hành đã nộp"
          rows={items}
          rowKey={(row) => row.id}
          busy={resource.loading}
          empty=""
          minWidth="min-w-220"
          columns={[
            {
              header: "Người nộp",
              cell: (row) => (
                <>
                  <Link href={`/quan-tri/hoc-tap/thuc-hanh/${row.id}`} className="font-semibold text-primary-700 hover:underline">
                    {row.recipientName}
                  </Link>
                  {row.email ? <div className="text-xs text-muted">{row.email}</div> : null}
                </>
              ),
            },
            { header: "Cấp", cell: (row) => `Level ${row.level} · ${row.levelName}` },
            {
              header: "Bài",
              cell: (row) => (
                <>
                  {row.taskCode}
                  <div className="max-w-64 break-words text-xs text-muted">{row.taskTitle}</div>
                </>
              ),
            },
            { header: "Lần nộp", cell: (row) => row.round },
            { header: "Ngày nộp", cell: (row) => formatDateTime(row.submittedAt) },
            {
              header: "Trạng thái",
              cell: (row) => (
                <>
                  <Badge tone={PRACTICE_STATUS_TONES[row.status]}>{PRACTICE_STATUS_LABELS[row.status]}</Badge>
                  {row.scorePercent !== null ? <div className="text-xs text-muted">{row.scorePercent}/100</div> : null}
                </>
              ),
            },
          ]}
        />
      ) : null}
    </div>
  );
}
