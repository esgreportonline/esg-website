"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { Button, IconButton, Input, Select } from "@/components/ui";
import { Badge } from "@/features/backoffice/components/badge";
import { ConfirmDialog } from "@/features/backoffice/components/confirm-dialog";
import { DataTable } from "@/features/backoffice/components/data-table";
import { LoadError, Loading, Notice } from "@/features/backoffice/components/states";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendJson, withQuery } from "@/features/backoffice/lib/api";
import { useResource } from "@/features/backoffice/lib/use-resource";

import {
  APPROVAL_LABELS,
  APPROVAL_TONES,
  CLUSTER_LABELS,
  DOMAIN_LABELS,
  INDUSTRY_LABELS,
  options,
  type Approval,
  type Domain,
  type QuestionItem,
  type ReleaseAsset,
} from "../types";
import { QuestionEditor, type EditorMode } from "./question-editor";

const ALL = "";
const PAGE = 50;

export function ReleaseQuestionsTab({
  releaseId,
  editable,
  assets,
  onChanged,
}: {
  releaseId: string;
  editable: boolean;
  assets: readonly ReleaseAsset[];
  onChanged: () => void;
}) {
  const notify = useNotify();
  const [level, setLevel] = useState(ALL);
  const [approval, setApproval] = useState(ALL);
  const [cluster, setCluster] = useState(ALL);
  const [domain, setDomain] = useState(ALL);
  const [search, setSearch] = useState("");
  const [visible, setVisible] = useState(PAGE);
  const path = withQuery(`/admin/learning/releases/${releaseId}/questions`, {
    level,
    approval,
    cluster,
    domain,
    q: search.trim(),
  });
  const resource = useResource<{ questions: QuestionItem[] }>(path);
  const everything = useResource<{ questions: QuestionItem[] }>(`/admin/learning/releases/${releaseId}/questions`);
  const [editor, setEditor] = useState<EditorMode | null>(null);
  const [removing, setRemoving] = useState<QuestionItem | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [bulkApproval, setBulkApproval] = useState("");
  const [bulkDomain, setBulkDomain] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const questions = resource.data?.questions ?? [];
  const allCodes = useMemo(() => (everything.data?.questions ?? []).map((item) => item.code), [everything.data]);
  const page = questions.slice(0, visible);
  const shownCodes = page.map((item) => item.code);
  const allShownSelected = shownCodes.length > 0 && shownCodes.every((code) => selected.has(code));

  function reload() {
    resource.reload();
    everything.reload();
    onChanged();
  }

  function toggle(code: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(code)) {
        next.delete(code);
      } else {
        next.add(code);
      }
      return next;
    });
  }

  async function remove(question: QuestionItem) {
    await sendJson("DELETE", `/admin/learning/releases/${releaseId}/questions/${question.code}`);
    setRemoving(null);
    setSelected((current) => {
      const next = new Set(current);
      next.delete(question.code);
      return next;
    });
    notify(`Đã xóa câu ${question.code}.`);
    reload();
  }

  async function applyBulk() {
    const body: { codes: string[]; approval?: Approval; domain?: Domain | null } = { codes: [...selected] };
    if (bulkApproval !== "") {
      body.approval = bulkApproval as Approval;
    }
    if (bulkDomain !== "") {
      body.domain = bulkDomain === "none" ? null : (bulkDomain as Domain);
    }
    setBulkBusy(true);
    try {
      const result = await sendJson<{ updated: number }>("POST", `/admin/learning/releases/${releaseId}/questions/bulk`, body);
      notify(`Đã cập nhật ${result.updated} câu.`);
      setSelected(new Set());
      setBulkApproval("");
      setBulkDomain("");
      reload();
    } catch (caught) {
      notify(errorMessage(caught, "Không cập nhật được."), "error");
    }
    setBulkBusy(false);
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <Select
          aria-label="Lọc theo cấp"
          value={level}
          placeholder="Cấp"
          options={[{ value: ALL, label: "Mọi cấp" }, ...[1, 2, 3, 4, 5].map((item) => ({ value: String(item), label: `Level ${item}` }))]}
          onChange={(event) => {
            setLevel(event.target.value);
            setVisible(PAGE);
          }}
        />
        <Select
          aria-label="Lọc theo trạng thái"
          value={approval}
          placeholder="Trạng thái"
          options={[{ value: ALL, label: "Mọi trạng thái" }, ...options(APPROVAL_LABELS)]}
          onChange={(event) => {
            setApproval(event.target.value);
            setVisible(PAGE);
          }}
        />
        <Select
          aria-label="Lọc theo loại câu hỏi"
          value={cluster}
          placeholder="Loại câu"
          options={[{ value: ALL, label: "Mọi loại câu" }, ...options(CLUSTER_LABELS)]}
          onChange={(event) => {
            setCluster(event.target.value);
            setVisible(PAGE);
          }}
        />
        <Select
          aria-label="Lọc theo nhóm năng lực"
          value={domain}
          placeholder="Nhóm năng lực"
          options={[{ value: ALL, label: "Mọi nhóm" }, { value: "none", label: "Chưa gán nhóm" }, ...options(DOMAIN_LABELS)]}
          onChange={(event) => {
            setDomain(event.target.value);
            setVisible(PAGE);
          }}
        />
        <Input
          aria-label="Tìm câu hỏi"
          className="lg:col-span-2"
          placeholder="Tìm theo mã hoặc nội dung"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setVisible(PAGE);
          }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          {resource.loading ? "Đang tải..." : `${questions.length} câu`}
          {selected.size > 0 ? `, đã chọn ${selected.size}` : ""}
          {editable && questions.length > 0 && questions.length <= 500 && !questions.every((item) => selected.has(item.code)) ? (
            <button
              type="button"
              className="ml-2 font-medium text-primary-700 underline"
              onClick={() => setSelected(new Set([...selected, ...questions.map((item) => item.code)]))}
            >
              Chọn cả {questions.length} câu đang lọc
            </button>
          ) : null}
        </p>
        {editable ? (
          <Button
            leadingIcon={<Plus aria-hidden className="size-4" />}
            onClick={() => setEditor({ kind: "create", level: level === ALL ? 1 : Number(level) })}
          >
            Thêm câu hỏi
          </Button>
        ) : null}
      </div>
      {editable && selected.size > 0 ? (
        <div className="flex flex-wrap items-end gap-2 rounded-card border border-primary-200 bg-primary-50 p-3">
          <div className="min-w-44 flex-1">
            <Select
              aria-label="Đổi trạng thái các câu đã chọn"
              value={bulkApproval}
              placeholder="Đổi trạng thái..."
              options={options(APPROVAL_LABELS)}
              onChange={(event) => setBulkApproval(event.target.value)}
            />
          </div>
          <div className="min-w-44 flex-1">
            <Select
              aria-label="Gán nhóm năng lực cho các câu đã chọn"
              value={bulkDomain}
              placeholder="Gán nhóm năng lực..."
              options={[{ value: "none", label: "Bỏ nhóm" }, ...options(DOMAIN_LABELS)]}
              onChange={(event) => setBulkDomain(event.target.value)}
            />
          </div>
          <Button loading={bulkBusy} disabled={bulkApproval === "" && bulkDomain === ""} onClick={() => void applyBulk()}>
            Áp dụng cho {selected.size} câu
          </Button>
          <Button variant="secondary" onClick={() => setSelected(new Set())}>
            Bỏ chọn
          </Button>
        </div>
      ) : null}
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.loading && !resource.data ? <Loading rows={5} /> : null}
      {resource.data && questions.length === 0 ? <Notice>Không có câu nào khớp bộ lọc.</Notice> : null}
      {questions.length > 0 ? (
        <DataTable
          label="Câu hỏi"
          rows={page}
          rowKey={(item) => item.code}
          busy={resource.loading}
          empty=""
          minWidth="min-w-220"
          columns={[
            ...(editable
              ? [
                  {
                    header: (
                      <input
                        type="checkbox"
                        aria-label="Chọn mọi câu đang lọc"
                        className="size-4 accent-primary-700"
                        checked={allShownSelected}
                        onChange={() =>
                          setSelected(allShownSelected ? new Set() : new Set([...selected, ...shownCodes]))
                        }
                      />
                    ),
                    cell: (item: QuestionItem) => (
                      <input
                        type="checkbox"
                        aria-label={`Chọn câu ${item.code}`}
                        className="size-4 accent-primary-700"
                        checked={selected.has(item.code)}
                        onChange={() => toggle(item.code)}
                      />
                    ),
                  },
                ]
              : []),
            {
              header: "Mã",
              cell: (item) => (
                <>
                  <div className="font-semibold">{item.code}</div>
                  <div className="text-xs text-muted">
                    {CLUSTER_LABELS[item.cluster]}
                    {item.industry === "general" ? "" : `, ${INDUSTRY_LABELS[item.industry]}`}
                  </div>
                </>
              ),
            },
            {
              header: "Câu hỏi",
              className: "max-w-xl",
              cell: (item) => (
                <>
                  <div className="line-clamp-2 break-words">{item.prompt}</div>
                  <div className="text-xs text-muted">
                    Đáp án: {item.answerKey.map((index) => "ABCD"[index]).join(", ")}
                    {item.assetCode ? ` · ${item.assetCode}` : ""}
                  </div>
                </>
              ),
            },
            {
              header: "Nhóm năng lực",
              cell: (item) =>
                item.domain === null ? <span className="text-muted">Chưa gán</span> : DOMAIN_LABELS[item.domain],
            },
            {
              header: "Trạng thái",
              cell: (item) => (
                <>
                  <Badge tone={APPROVAL_TONES[item.approval]}>{APPROVAL_LABELS[item.approval]}</Badge>
                  {item.reviewer ? <div className="mt-0.5 text-xs text-muted">{item.reviewer}</div> : null}
                </>
              ),
            },
            {
              header: <span className="sr-only">Thao tác</span>,
              cell: (item) => (
                <div className="flex justify-end gap-1">
                  <IconButton
                    label={`${editable ? "Sửa" : "Xem"} câu ${item.code}`}
                    onClick={() => setEditor({ kind: "edit", question: item })}
                  >
                    <Pencil aria-hidden className="size-4" />
                  </IconButton>
                  {editable ? (
                    <IconButton label={`Xóa câu ${item.code}`} tone="danger" onClick={() => setRemoving(item)}>
                      <Trash2 aria-hidden className="size-4" />
                    </IconButton>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      ) : null}
      {questions.length > visible ? (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setVisible((current) => current + PAGE)}>
            Xem thêm ({questions.length - visible} câu còn lại)
          </Button>
        </div>
      ) : null}
      {editor ? (
        <QuestionEditor
          key={editor.kind === "edit" ? editor.question.code : "new"}
          releaseId={releaseId}
          mode={editor}
          assets={assets}
          existingCodes={allCodes}
          readOnly={!editable}
          onAssetsChanged={reload}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            reload();
          }}
        />
      ) : null}
      {removing ? (
        <ConfirmDialog
          title={`Xóa câu ${removing.code}?`}
          confirmLabel="Xóa câu"
          busyLabel="Đang xóa..."
          onConfirm={() => remove(removing)}
          onCancel={() => setRemoving(null)}
        >
          Câu hỏi bị xóa khỏi bản nháp này. Bản đang dùng và các lượt thi cũ không bị ảnh hưởng.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
