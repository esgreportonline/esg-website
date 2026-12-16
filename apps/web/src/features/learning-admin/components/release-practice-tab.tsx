"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";

import { Button, Field, IconButton, Input, Modal, Select, Textarea } from "@/components/ui";
import { Badge } from "@/features/backoffice/components/badge";
import { ConfirmDialog } from "@/features/backoffice/components/confirm-dialog";
import { DataTable } from "@/features/backoffice/components/data-table";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendJson } from "@/features/backoffice/lib/api";

import { INDUSTRY_LABELS, options, type Industry, type PracticeCriterionDef, type PracticeTaskDef } from "../types";

interface CriterionDraft {
  title: string;
  weight: string;
  required: boolean;
  description: string;
}

function weightSum(criteria: readonly CriterionDraft[]): number {
  return Math.round(criteria.reduce((sum, item) => sum + (Number(item.weight) || 0), 0) * 100) / 100;
}

function TaskDialog({
  releaseId,
  task,
  usedCodes,
  readOnly,
  onClose,
  onSaved,
}: {
  releaseId: string;
  task: PracticeTaskDef | null;
  usedCodes: readonly string[];
  readOnly: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [code, setCode] = useState(task?.code ?? "");
  const [level, setLevel] = useState(String(task?.level ?? 2));
  const [industry, setIndustry] = useState<Industry>(task?.industry ?? "general");
  const [title, setTitle] = useState(task?.title ?? "");
  const [deliverables, setDeliverables] = useState(task?.deliverables ?? "");
  const [format, setFormat] = useState(task?.format ?? "");
  const [condition, setCondition] = useState(task?.condition ?? "");
  const [criteria, setCriteria] = useState<CriterionDraft[]>(
    task?.criteria.map((item) => ({
      title: item.title,
      weight: String(item.weight),
      required: item.required,
      description: item.description,
    })) ?? [{ title: "", weight: "100", required: true, description: "" }],
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const total = weightSum(criteria);
  const isFour = level === "4";

  function setCriterion(index: number, value: Partial<CriterionDraft>) {
    setCriteria((current) => current.map((item, at) => (at === index ? { ...item, ...value } : item)));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const finalCode = (task?.code ?? code).trim().toUpperCase();
    if (!/^P[0-9][A-Z0-9-]{0,20}$/.test(finalCode)) {
      setError("Mã bài có dạng P2, P3, P4-MFG (bắt đầu bằng chữ P và số cấp).");
      return;
    }
    if (task === null && usedCodes.includes(finalCode)) {
      setError(`Mã bài ${finalCode} đã tồn tại.`);
      return;
    }
    if (title.trim() === "") {
      setError("Hãy nhập tên bài.");
      return;
    }
    if (criteria.some((item) => item.title.trim() === "" || !(Number(item.weight) > 0))) {
      setError("Mỗi tiêu chí cần có tên và trọng số lớn hơn 0.");
      return;
    }
    if (Math.abs(total - 100) > 0.01) {
      setError(`Tổng trọng số là ${total}, cần bằng 100.`);
      return;
    }
    if (isFour && industry === "general") {
      setError("Level 4 cần chọn một ngành cụ thể.");
      return;
    }
    const payload: Omit<PracticeTaskDef, "code" | "criteria"> & { criteria: PracticeCriterionDef[] } = {
      level: Number(level),
      industry: isFour ? industry : "general",
      title: title.trim(),
      deliverables: deliverables.trim(),
      format: format.trim(),
      condition: condition.trim(),
      criteria: criteria.map((item, index) => ({
        code: `${finalCode}-C${index + 1}`,
        title: item.title.trim(),
        weight: Number(item.weight),
        required: item.required,
        description: item.description.trim(),
      })),
    };
    setError(null);
    setBusy(true);
    try {
      await sendJson("PUT", `/admin/learning/releases/${releaseId}/practice/${finalCode}`, payload);
      notify(`Đã lưu bài ${finalCode}.`);
      onSaved();
    } catch (caught) {
      setError(errorMessage(caught, "Không lưu được bài thực hành."));
      setBusy(false);
    }
  }

  return (
    <Modal title={task === null ? "Thêm bài thực hành" : `${readOnly ? "Bài" : "Sửa bài"} ${task.code}`} size="md" onClose={onClose} dismissible={!busy}>
      <form onSubmit={(event) => void submit(event)}>
      <fieldset disabled={readOnly} className="min-w-0 space-y-4 border-0 p-0">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Mã bài" htmlFor="p-code" required hint={task === null ? "Ví dụ P2 (Level 2), P4-MFG (Level 4 ngành sản xuất)" : undefined}>
            <Input id="p-code" value={task?.code ?? code} disabled={task !== null} maxLength={22} onChange={(event) => setCode(event.target.value.toUpperCase())} />
          </Field>
          <Field label="Cấp" htmlFor="p-level">
            <Select
              id="p-level"
              value={level}
              placeholder="Chọn cấp"
              options={[2, 3, 4, 5].map((item) => ({ value: String(item), label: `Level ${item}` }))}
              onChange={(event) => setLevel(event.target.value)}
            />
          </Field>
          <Field label="Ngành" htmlFor="p-industry" hint={isFour ? undefined : "Chỉ Level 4 chia theo ngành."}>
            <Select
              id="p-industry"
              value={isFour ? industry : "general"}
              placeholder="Chọn ngành"
              disabled={!isFour}
              options={options(INDUSTRY_LABELS)}
              onChange={(event) => setIndustry(event.target.value as Industry)}
            />
          </Field>
        </div>
        <Field label="Tên bài" htmlFor="p-title" required>
          <Input id="p-title" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Sản phẩm cần nộp" htmlFor="p-deliverables">
          <Textarea id="p-deliverables" value={deliverables} maxLength={3000} onChange={(event) => setDeliverables(event.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hình thức nộp bài" htmlFor="p-format" hint="Ví dụ: Đề án và 15 phút bảo vệ.">
            <Input id="p-format" value={format} maxLength={300} onChange={(event) => setFormat(event.target.value)} />
          </Field>
          <Field label="Lưu ý khi làm bài" htmlFor="p-condition" hint="Hiện cho học viên trước khi nộp.">
            <Input id="p-condition" value={condition} maxLength={1000} onChange={(event) => setCondition(event.target.value)} />
          </Field>
        </div>
        <fieldset className="space-y-3">
          <legend className="text-[0.8125rem] font-medium">
            Tiêu chí chấm (điểm 0 đến 4). Tổng trọng số:{" "}
            <span className={Math.abs(total - 100) > 0.01 ? "text-danger-600" : "text-primary-700"}>{total}/100</span>
          </legend>
          {criteria.map((item, index) => (
            <div key={index} className="space-y-2 rounded-control border border-border p-3">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Field label={`Tiêu chí ${index + 1}`} htmlFor={`p-c-title-${index}`}>
                    <Input id={`p-c-title-${index}`} value={item.title} maxLength={200} onChange={(event) => setCriterion(index, { title: event.target.value })} />
                  </Field>
                </div>
                <div className="w-24 shrink-0">
                  <Field label="Tỷ trọng (điểm)" htmlFor={`p-c-weight-${index}`}>
                    <Input id={`p-c-weight-${index}`} type="number" min={0} max={100} step="0.5" value={item.weight} onChange={(event) => setCriterion(index, { weight: event.target.value })} />
                  </Field>
                </div>
                <IconButton
                  label={`Xóa tiêu chí ${index + 1}`}
                  tone="danger"
                  disabled={criteria.length === 1}
                  onClick={() => setCriteria((current) => current.filter((_, at) => at !== index))}
                >
                  <Trash2 aria-hidden className="size-4" />
                </IconButton>
              </div>
              <Textarea
                aria-label={`Mô tả tiêu chí ${index + 1}`}
                className="min-h-12"
                placeholder="Mô tả yêu cầu"
                value={item.description}
                maxLength={1000}
                onChange={(event) => setCriterion(index, { description: event.target.value })}
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary-700"
                  checked={item.required}
                  onChange={(event) => setCriterion(index, { required: event.target.checked })}
                />
                Tiêu chí bắt buộc: phải được ít nhất 2 trên 4 điểm, nếu không bài không đạt dù tổng điểm cao
              </label>
            </div>
          ))}
          {criteria.length < 12 ? (
            <Button
              variant="secondary"
              size="sm"
              leadingIcon={<Plus aria-hidden className="size-4" />}
              onClick={() => setCriteria((current) => [...current, { title: "", weight: "0", required: false, description: "" }])}
            >
              Thêm tiêu chí
            </Button>
          ) : null}
        </fieldset>
        {error ? (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        ) : null}
      </fieldset>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {readOnly ? "Đóng" : "Hủy"}
          </Button>
          {readOnly ? null : (
            <Button type="submit" loading={busy}>
              Lưu bài
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}

export function ReleasePracticeTab({
  releaseId,
  tasks,
  openLevels,
  editable,
  onChanged,
}: {
  releaseId: string;
  tasks: readonly PracticeTaskDef[];
  openLevels: readonly number[];
  editable: boolean;
  onChanged: () => void;
}) {
  const notify = useNotify();
  const [editing, setEditing] = useState<PracticeTaskDef | "new" | null>(null);
  const [removing, setRemoving] = useState<PracticeTaskDef | null>(null);

  async function remove(task: PracticeTaskDef) {
    await sendJson("DELETE", `/admin/learning/releases/${releaseId}/practice/${task.code}`);
    setRemoving(null);
    notify(`Đã xóa bài ${task.code}.`);
    onChanged();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          Mỗi cấp mở từ Level 2 trở lên cần một bài (Level 4: một bài cho mỗi ngành). Đạt khi từ 80/100 và mọi tiêu chí bắt buộc từ 2/4.
        </p>
        {editable ? (
          <Button leadingIcon={<Plus aria-hidden className="size-4" />} onClick={() => setEditing("new")}>
            Thêm bài
          </Button>
        ) : null}
      </div>
      <DataTable
        label="Bài thực hành"
        rows={tasks}
        rowKey={(task) => task.code}
        empty="Chưa có bài thực hành."
        minWidth="min-w-180"
        columns={[
          { header: "Mã", cell: (task) => <span className="font-semibold">{task.code}</span> },
          {
            header: "Cấp",
            cell: (task) => (
              <>
                Level {task.level}
                {task.industry === "general" ? "" : `, ${INDUSTRY_LABELS[task.industry]}`}
                {openLevels.includes(task.level) ? null : <div className="text-xs text-muted">Cấp chưa mở</div>}
              </>
            ),
          },
          { header: "Tên bài", cell: (task) => <span className="break-words">{task.title}</span> },
          {
            header: "Tiêu chí",
            cell: (task) => {
              const sum = task.criteria.reduce((value, item) => value + item.weight, 0);
              return (
                <Badge tone={Math.abs(sum - 100) < 0.01 ? "green" : "red"}>
                  {task.criteria.length} tiêu chí, {sum}/100
                </Badge>
              );
            },
          },
          {
            header: <span className="sr-only">Thao tác</span>,
            cell: (task) => (
              <div className="flex justify-end gap-1">
                <IconButton label={`${editable ? "Sửa" : "Xem"} bài ${task.code}`} onClick={() => setEditing(task)}>
                  <Pencil aria-hidden className="size-4" />
                </IconButton>
                {editable ? (
                  <IconButton label={`Xóa bài ${task.code}`} tone="danger" onClick={() => setRemoving(task)}>
                    <Trash2 aria-hidden className="size-4" />
                  </IconButton>
                ) : null}
              </div>
            ),
          },
        ]}
      />
      {editing ? (
        <TaskDialog
          key={editing === "new" ? "new" : editing.code}
          releaseId={releaseId}
          task={editing === "new" ? null : editing}
          usedCodes={tasks.map((task) => task.code)}
          readOnly={!editable}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChanged();
          }}
        />
      ) : null}
      {removing ? (
        <ConfirmDialog
          title={`Xóa bài ${removing.code}?`}
          confirmLabel="Xóa bài"
          busyLabel="Đang xóa..."
          onConfirm={() => remove(removing)}
          onCancel={() => setRemoving(null)}
        >
          Bài bị xóa khỏi bản nháp. Cấp đang mở mà thiếu bài thực hành sẽ không xuất bản được.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
