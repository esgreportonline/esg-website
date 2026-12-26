"use client";

import { Download, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button, Card, Field, Modal, Textarea } from "@/components/ui";

import { downloadFile, errorMessage, sendJson, withQuery } from "../../lib/api";
import { formatDateTime } from "../../lib/dates";
import {
  EVIDENCE_REASON_LABELS,
  EVIDENCE_RESULT_LABELS,
  EVIDENCE_RESULT_TONES,
  toOptions,
} from "../../lib/labels";
import type {
  AdminEvidence,
  AdminEvidenceList,
  EvidenceResult,
} from "../../lib/types";
import { PAGE_SIZE, useQueryState } from "../../lib/use-query-state";
import { useResource } from "../../lib/use-resource";
import { Badge } from "../badge";
import { DataTable, Pagination, type Column } from "../data-table";
import { FilterBar, FilterSelect, SearchBox } from "../filters";
import { PageHeader } from "../page-header";
import { LoadError, Loading, Notice } from "../states";
import { useNotify } from "../toast";

const OVERRIDE_OPTIONS = [
  { value: "yes", label: "Đã ghi đè" },
  { value: "no", label: "Chưa ghi đè" },
] as const;

type Choice = "valid" | "invalid" | "clear";

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("vi-VN")} KB`;
}

function reasonText(reason: string | null): string {
  return reason === null ? "" : (EVIDENCE_REASON_LABELS[reason] ?? reason);
}

function OverrideDialog({
  item,
  onClose,
  onSaved,
}: {
  item: AdminEvidence;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [note, setNote] = useState(item.override?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const noteError =
    choice !== null && choice !== "clear" && note.trim().length < 5
      ? "Nhập lý do ít nhất 5 ký tự."
      : undefined;
  const choices: { value: Choice; label: string; hint: string }[] = [
    {
      value: "valid",
      label: "Hợp lệ",
      hint: "Tệp được chấp nhận và vào báo cáo.",
    },
    {
      value: "invalid",
      label: "Không hợp lệ",
      hint: "Tệp bị loại khỏi báo cáo; người dùng thấy tệp chưa được chấp nhận.",
    },
    ...(item.override === null
      ? []
      : [
          {
            value: "clear" as const,
            label: "Bỏ ghi đè",
            hint: "Quay lại kết quả do AI kiểm tra.",
          },
        ]),
  ];

  async function save() {
    if (choice === null || noteError || isSaving) {
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await sendJson("PUT", `/admin/evidence/${item.id}/override`, {
        status: choice === "clear" ? null : choice,
        note: choice === "clear" ? "" : note.trim(),
      });
      notify(choice === "clear" ? "Đã bỏ ghi đè." : "Đã lưu kết quả ghi đè.");
      onSaved();
      onClose();
    } catch (caught) {
      setError(errorMessage(caught, "Không lưu được kết quả ghi đè."));
      setIsSaving(false);
    }
  }

  return (
    <Modal
      title="Ghi đè kết quả kiểm tra"
      size="md"
      onClose={onClose}
      dismissible={!isSaving}
    >
      <div className="space-y-4">
        <div className="space-y-1 text-sm">
          <p className="font-semibold break-words">{item.name}</p>
          <p className="text-muted">
            {item.companyName}, câu {item.questionCode}
          </p>
          <p className="text-muted">
            AI: {EVIDENCE_RESULT_LABELS[item.ai.status]}
            {item.ai.reason ? ` (${reasonText(item.ai.reason)})` : ""}
            {item.ai.confidence === null
              ? ""
              : `, độ tin cậy ${item.ai.confidence}`}
          </p>
          {item.ai.note ? (
            <p className="text-muted">Nhận xét của AI: {item.ai.note}</p>
          ) : null}
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Kết quả mới</legend>
          {choices.map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer items-start gap-3 rounded-control border border-border p-3"
            >
              <input
                type="radio"
                name="override-choice"
                className="mt-1"
                checked={choice === option.value}
                onChange={() => setChoice(option.value)}
              />
              <span>
                <span className="block text-sm font-medium">
                  {option.label}
                </span>
                <span className="block text-xs text-muted">{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {choice !== null && choice !== "clear" ? (
          <Field
            label="Lý do ghi đè"
            htmlFor="override-note"
            hint="Chỉ quản trị thấy, được ghi vào lịch sử thao tác."
            error={noteError}
          >
            <Textarea
              id="override-note"
              maxLength={500}
              value={note}
              aria-invalid={Boolean(noteError)}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={isSaving} onClick={onClose}>
            Hủy
          </Button>
          <Button
            loading={isSaving}
            disabled={choice === null || Boolean(noteError)}
            onClick={() => void save()}
          >
            Lưu
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <Card className="min-w-36 flex-1 p-4">
      <p className="text-2xl font-bold tabular-nums text-primary-800">
        {value.toLocaleString("vi-VN")}
      </p>
      <p className="text-sm text-muted">{label}</p>
    </Card>
  );
}

export function EvidencePage() {
  const notify = useNotify();
  const query = useQueryState();
  const result = query.get("result");
  const overridden = query.get("overridden");
  const q = query.get("q");
  const list = useResource<AdminEvidenceList>(
    withQuery("/admin/evidence", {
      result,
      overridden,
      q,
      limit: PAGE_SIZE,
      offset: query.offset,
    }),
  );
  const [editing, setEditing] = useState<AdminEvidence | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function download(item: AdminEvidence) {
    setBusy(item.id);
    try {
      await downloadFile(`/admin/evidence/${item.id}/file`, item.name);
    } catch (caught) {
      notify(errorMessage(caught, "Không tải được tệp."), "error");
    } finally {
      setBusy(null);
    }
  }

  const columns: Column<AdminEvidence>[] = [
    {
      header: "Tệp",
      className: "max-w-64",
      cell: (row) => (
        <div className="space-y-1">
          <div className="break-words font-semibold">{row.name}</div>
          <div className="text-xs text-muted">
            {formatSize(row.size)}, {formatDateTime(row.createdAt)}
          </div>
          <Button
            variant="secondary"
            loading={busy === row.id}
            leadingIcon={<Download aria-hidden className="size-4" />}
            onClick={() => void download(row)}
          >
            Tải về
          </Button>
        </div>
      ),
    },
    {
      header: "Doanh nghiệp, câu hỏi",
      className: "max-w-80",
      cell: (row) => (
        <div className="space-y-1">
          <Link
            href={`/quan-tri/doanh-nghiep/${row.companyId}`}
            className="font-semibold text-primary-700 hover:underline"
          >
            {row.companyName}
          </Link>
          <div className="text-xs text-muted">Báo cáo {row.reportCode}</div>
          <div className="text-sm">
            <span className="font-medium">{row.questionCode}</span>
            {row.questionText ? (
              <span className="line-clamp-3 text-muted">
                {" "}
                {row.questionText}
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      header: "Kết quả AI",
      className: "max-w-72",
      cell: (row) => (
        <div className="space-y-1">
          <Badge tone={EVIDENCE_RESULT_TONES[row.ai.status]}>
            {EVIDENCE_RESULT_LABELS[row.ai.status]}
          </Badge>
          {row.ai.reason ? (
            <div className="text-sm">{reasonText(row.ai.reason)}</div>
          ) : null}
          {row.ai.confidence === null ? null : (
            <div className="text-xs text-muted">
              Độ tin cậy {row.ai.confidence}/100
            </div>
          )}
          {row.ai.note ? (
            <p className="line-clamp-4 break-words text-xs text-muted">
              {row.ai.note}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      header: "Kết quả áp dụng",
      className: "max-w-64",
      cell: (row) => (
        <div className="space-y-1">
          <Badge tone={EVIDENCE_RESULT_TONES[row.effective.status]}>
            {EVIDENCE_RESULT_LABELS[row.effective.status]}
          </Badge>
          {row.override ? (
            <>
              <div className="text-xs text-muted">
                Ghi đè bởi {row.override.adminName ?? "tài khoản đã xóa"}
                {row.override.at ? `, ${formatDateTime(row.override.at)}` : ""}
              </div>
              <p className="break-words text-xs">{row.override.note}</p>
            </>
          ) : null}
        </div>
      ),
    },
    {
      header: "Thao tác",
      cell: (row) => (
        <Button
          variant="secondary"
          className="whitespace-nowrap"
          leadingIcon={<ShieldCheck aria-hidden className="size-4" />}
          onClick={() => setEditing(row)}
        >
          Ghi đè
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Minh chứng"
        description="Tệp minh chứng doanh nghiệp đã tải lên và kết quả AI sàng lọc. Có thể tải tệp về, ghi đè kết quả; mọi thao tác được ghi vào lịch sử."
      />
      <Notice>
        AI chỉ sàng lọc, không chứng thực giấy tờ. Tệp bị đánh dấu không hợp lệ
        sẽ không vào báo cáo. Kết quả ghi đè luôn được ưu tiên, kể cả khi người
        dùng bấm kiểm tra lại.
      </Notice>
      <FilterBar active={query.active} onClear={query.clear}>
        <SearchBox
          value={q}
          placeholder="Tên doanh nghiệp, mã báo cáo, tên tệp, mã câu"
          onChange={(value) => query.set({ q: value })}
        />
        <FilterSelect
          label="Kết quả áp dụng"
          value={result}
          options={toOptions(EVIDENCE_RESULT_LABELS)}
          onChange={(value) => query.set({ result: value })}
        />
        <FilterSelect
          label="Ghi đè"
          value={overridden}
          options={OVERRIDE_OPTIONS}
          onChange={(value) => query.set({ overridden: value })}
        />
      </FilterBar>
      {list.error ? (
        <LoadError error={list.error} onRetry={list.reload} />
      ) : null}
      {list.data ? (
        <>
          <div className="flex flex-wrap gap-3">
            {(Object.keys(EVIDENCE_RESULT_LABELS) as EvidenceResult[]).map(
              (key) => (
                <Figure
                  key={key}
                  value={list.data?.counts[key] ?? 0}
                  label={EVIDENCE_RESULT_LABELS[key]}
                />
              ),
            )}
          </div>
          <DataTable
            label="Danh sách minh chứng"
            columns={columns}
            rows={list.data.items}
            rowKey={(row) => row.id}
            busy={list.loading}
            minWidth="min-w-240"
            empty="Chưa có tệp minh chứng nào."
          />
          <Pagination
            page={query.page}
            total={list.data.total}
            onChange={(page) => query.set({ page: String(page) })}
          />
        </>
      ) : list.loading ? (
        <Loading />
      ) : null}
      {editing ? (
        <OverrideDialog
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={list.reload}
        />
      ) : null}
    </div>
  );
}
