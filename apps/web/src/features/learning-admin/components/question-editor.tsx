"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";

import { Button, Field, Input, Modal, Select, Switch, Textarea } from "@/components/ui";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendJson } from "@/features/backoffice/lib/api";

import { QuestionMediaUpload } from "./question-media-upload";
import {
  APPROVAL_LABELS,
  CLUSTER_LABELS,
  DOMAIN_LABELS,
  FORMAT_LABELS,
  INDUSTRY_LABELS,
  options,
  type Approval,
  type Cluster,
  type Domain,
  type Industry,
  type QuestionFormat,
  type QuestionItem,
  type QuestionSaveResult,
  type ReleaseAsset,
} from "../types";

const LETTERS = ["A", "B", "C", "D"] as const;
const NONE = "none";

export type EditorMode =
  | { kind: "edit"; question: QuestionItem }
  | { kind: "create"; level: number };

interface FormState {
  code: string;
  level: number;
  cluster: Cluster;
  industry: Industry;
  format: QuestionFormat;
  domain: Domain | typeof NONE;
  topic: string;
  prompt: string;
  options: string[];
  answerKey: number[];
  explanation: string;
  assetCode: string;
  requiredStudy: boolean;
  requiredAssetCode: string;
  minSeconds: string;
  points: string;
  source: string;
  approval: Approval;
  note: string;
}

function suggestCode(level: number, cluster: Cluster, existing: readonly string[]): string {
  const prefix = `L${level}-${cluster === "esg" ? "ESG" : "ERO"}-`;
  const highest = existing.reduce((max, code) => {
    if (!code.startsWith(prefix)) {
      return max;
    }
    const value = Number(code.slice(prefix.length));
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 0);
  return `${prefix}${String(highest + 1).padStart(3, "0")}`;
}

function initial(mode: EditorMode, existing: readonly string[]): FormState {
  if (mode.kind === "edit") {
    const q = mode.question;
    return {
      code: q.code,
      level: q.level,
      cluster: q.cluster,
      industry: q.industry,
      format: q.format,
      domain: q.domain ?? NONE,
      topic: q.topic,
      prompt: q.prompt,
      options: [...q.options],
      answerKey: [...q.answerKey],
      explanation: q.explanation,
      assetCode: q.assetCode ?? "",
      requiredStudy: q.requiredStudy,
      requiredAssetCode: q.requiredAssetCode ?? "",
      minSeconds: String(q.minSeconds),
      points: String(q.points),
      source: q.source,
      approval: q.approval,
      note: q.note ?? "",
    };
  }
  return {
    code: suggestCode(mode.level, "esg", existing),
    level: mode.level,
    cluster: "esg",
    industry: "general",
    format: "text",
    domain: NONE,
    topic: "",
    prompt: "",
    options: ["", "", "", ""],
    answerKey: [],
    explanation: "",
    assetCode: "",
    requiredStudy: false,
    requiredAssetCode: "",
    minSeconds: "0",
    points: "1",
    source: "",
    approval: "pending",
    note: "",
  };
}

function validate(form: FormState): string | null {
  if (form.prompt.trim() === "") {
    return "Hãy nhập nội dung câu hỏi.";
  }
  if (form.options.some((option) => option.trim() === "")) {
    return "Hãy nhập đủ 4 lựa chọn A đến D.";
  }
  if (form.answerKey.length === 0) {
    return "Hãy chọn ít nhất một đáp án đúng.";
  }
  if ((form.format === "image" || form.format === "video") && form.assetCode === "") {
    return "Câu dạng hình ảnh hoặc video phải chọn học liệu.";
  }
  const seconds = Number(form.minSeconds);
  const points = Number(form.points);
  if (!Number.isInteger(seconds) || seconds < 0) {
    return "Giây tối thiểu phải là số nguyên từ 0.";
  }
  if (!Number.isInteger(points) || points < 1) {
    return "Điểm phải là số nguyên từ 1.";
  }
  return null;
}

function changes(form: FormState, question: QuestionItem): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  const set = (key: string, value: unknown, before: unknown): void => {
    if (JSON.stringify(value) !== JSON.stringify(before)) {
      next[key] = value;
    }
  };
  set("prompt", form.prompt.trim(), question.prompt);
  set("options", form.options.map((option) => option.trim()), question.options);
  set("answerKey", [...form.answerKey].sort((a, b) => a - b), question.answerKey);
  set("format", form.format, question.format);
  set("industry", form.industry, question.industry);
  set("domain", form.domain === NONE ? null : form.domain, question.domain);
  set("topic", form.topic.trim(), question.topic);
  set("explanation", form.explanation.trim(), question.explanation);
  set("assetCode", form.assetCode === "" ? null : form.assetCode, question.assetCode);
  set("requiredStudy", form.requiredStudy, question.requiredStudy);
  set("requiredAssetCode", form.requiredAssetCode === "" ? null : form.requiredAssetCode, question.requiredAssetCode);
  set("minSeconds", Number(form.minSeconds), question.minSeconds);
  set("points", Number(form.points), question.points);
  set("source", form.source.trim(), question.source);
  set("approval", form.approval, question.approval);
  set("note", form.note.trim() === "" ? null : form.note.trim(), question.note);
  return next;
}

export function QuestionEditor({
  releaseId,
  mode,
  assets,
  existingCodes,
  readOnly = false,
  onClose,
  onSaved,
  onAssetsChanged,
}: {
  releaseId: string;
  mode: EditorMode;
  assets: readonly ReleaseAsset[];
  existingCodes: readonly string[];
  readOnly?: boolean;
  onClose: () => void;
  onSaved: () => void;
  onAssetsChanged: () => void;
}) {
  const notify = useNotify();
  const [form, setForm] = useState<FormState>(() => initial(mode, existingCodes));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadedAssets, setUploadedAssets] = useState<ReleaseAsset[]>([]);
  const uploaded = useRef<string[]>([]);
  const editing = mode.kind === "edit";
  const patch = (value: Partial<FormState>): void => setForm((current) => ({ ...current, ...value }));
  const allAssets = [...assets, ...uploadedAssets.filter((added) => !assets.some((asset) => asset.code === added.code))];
  const assetOptions = allAssets.map((asset) => ({
    value: asset.code,
    label: `${asset.code} - ${asset.title}`,
  }));
  const videoOptions = allAssets
    .filter((asset) => asset.kind === "video")
    .map((asset) => ({ value: asset.code, label: `${asset.code} - ${asset.title}` }));

  async function discard(keep: string | null): Promise<void> {
    const stale = uploaded.current.filter((code) => code !== keep);
    uploaded.current = uploaded.current.filter((code) => code === keep);
    if (stale.length === 0) {
      return;
    }
    await Promise.all(
      stale.map((code) =>
        sendJson("DELETE", `/admin/learning/releases/${releaseId}/assets/${code}`).catch(() => undefined),
      ),
    );
    onAssetsChanged();
  }

  function close(): void {
    void discard(null);
    onClose();
  }

  function setLevelOrCluster(level: number, cluster: Cluster) {
    patch({
      level,
      cluster,
      industry: level === 4 ? form.industry : "general",
      code: suggestCode(level, cluster, existingCodes),
    });
  }

  function toggleAnswer(index: number) {
    patch({
      answerKey: form.answerKey.includes(index)
        ? form.answerKey.filter((item) => item !== index)
        : [...form.answerKey, index].sort((a, b) => a - b),
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const problem = validate(form);
    if (problem !== null) {
      setError(problem);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (mode.kind === "edit") {
        const body = changes(form, mode.question);
        if (Object.keys(body).length === 0) {
          close();
          return;
        }
        const result = await sendJson<QuestionSaveResult>(
          "PATCH",
          `/admin/learning/releases/${releaseId}/questions/${mode.question.code}`,
          body,
        );
        notify(
          result.approvalReset
            ? `Đã lưu ${form.code}. Nội dung đã sửa nên câu chuyển về “Chờ duyệt”.`
            : `Đã lưu ${form.code}.`,
        );
      } else {
        await sendJson<QuestionSaveResult>("POST", `/admin/learning/releases/${releaseId}/questions`, {
          code: form.code.trim(),
          level: form.level,
          cluster: form.cluster,
          industry: form.industry,
          format: form.format,
          domain: form.domain === NONE ? null : form.domain,
          topic: form.topic.trim(),
          prompt: form.prompt.trim(),
          options: form.options.map((option) => option.trim()),
          answerKey: [...form.answerKey].sort((a, b) => a - b),
          explanation: form.explanation.trim(),
          assetCode: form.assetCode === "" ? null : form.assetCode,
          requiredStudy: form.requiredStudy,
          requiredAssetCode: form.requiredAssetCode === "" ? null : form.requiredAssetCode,
          minSeconds: Number(form.minSeconds),
          points: Number(form.points),
          source: form.source.trim(),
          approval: form.approval,
          note: form.note.trim() === "" ? null : form.note.trim(),
        });
        notify(`Đã thêm câu ${form.code}.`);
      }
      await discard(form.assetCode === "" ? null : form.assetCode);
      onSaved();
    } catch (caught) {
      setError(errorMessage(caught, "Không lưu được câu hỏi."));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={readOnly ? `Câu ${form.code}` : editing ? `Sửa câu ${form.code}` : "Thêm câu hỏi"}
      size="md"
      onClose={close}
      dismissible={!busy}
    >
      <form onSubmit={(event) => void submit(event)}>
      <fieldset disabled={readOnly} className="min-w-0 space-y-4 border-0 p-0">
        {editing ? null : (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Cấp" htmlFor="q-level">
              <Select
                id="q-level"
                value={String(form.level)}
                placeholder="Chọn cấp"
                options={[1, 2, 3, 4, 5].map((level) => ({ value: String(level), label: `Level ${level}` }))}
                onChange={(event) => setLevelOrCluster(Number(event.target.value), form.cluster)}
              />
            </Field>
            <Field label="Loại câu hỏi" htmlFor="q-cluster" hint="Kiến thức ESG, hay cách dùng ESG Report Online.">
              <Select
                id="q-cluster"
                value={form.cluster}
                placeholder="Chọn loại câu"
                options={options(CLUSTER_LABELS)}
                onChange={(event) => setLevelOrCluster(form.level, event.target.value as Cluster)}
              />
            </Field>
            <Field label="Mã câu" htmlFor="q-code" required>
              <Input id="q-code" value={form.code} maxLength={20} onChange={(event) => patch({ code: event.target.value.toUpperCase() })} />
            </Field>
          </div>
        )}
        <Field label="Câu hỏi" htmlFor="q-prompt" required>
          <Textarea id="q-prompt" value={form.prompt} maxLength={2000} onChange={(event) => patch({ prompt: event.target.value })} />
        </Field>
        <fieldset className="space-y-2">
          <legend className="text-[0.8125rem] font-medium">Lựa chọn (tích ô bên trái cho các đáp án đúng)</legend>
          {LETTERS.map((letter, index) => (
            <div key={letter} className="flex items-center gap-3">
              <input
                type="checkbox"
                aria-label={`Đáp án ${letter} đúng`}
                className="size-5 shrink-0 accent-primary-700"
                checked={form.answerKey.includes(index)}
                onChange={() => toggleAnswer(index)}
              />
              <span aria-hidden className="w-4 text-sm font-semibold">
                {letter}
              </span>
              <Input
                aria-label={`Lựa chọn ${letter}`}
                value={form.options[index] ?? ""}
                maxLength={600}
                onChange={(event) =>
                  patch({ options: form.options.map((option, at) => (at === index ? event.target.value : option)) })
                }
              />
            </div>
          ))}
        </fieldset>
        <Field label="Giải thích" htmlFor="q-explanation" hint="Chỉ hiện cho học viên sau khi nộp bài.">
          <Textarea id="q-explanation" value={form.explanation} maxLength={3000} onChange={(event) => patch({ explanation: event.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Chủ đề (không bắt buộc)" htmlFor="q-topic">
            <Input id="q-topic" value={form.topic} maxLength={200} onChange={(event) => patch({ topic: event.target.value })} />
          </Field>
          <Field label="Nhóm năng lực" htmlFor="q-domain" hint="Dùng để vẽ biểu đồ năng lực ở trang 2 của chứng nhận.">
            <Select
              id="q-domain"
              value={form.domain}
              placeholder="Chọn nhóm"
              options={[{ value: NONE, label: "Chưa gán" }, ...options(DOMAIN_LABELS)]}
              onChange={(event) => patch({ domain: event.target.value as Domain | typeof NONE })}
            />
          </Field>
          <Field label="Hình thức câu hỏi" htmlFor="q-format" hint="Chữ: câu thường. Hình ảnh hoặc video: câu kèm học liệu.">
            <Select
              id="q-format"
              value={form.format}
              placeholder="Chọn dạng"
              options={options(FORMAT_LABELS)}
              onChange={(event) => patch({ format: event.target.value as QuestionFormat })}
            />
          </Field>
          <Field label="Ngành" htmlFor="q-industry" hint={form.level === 4 ? undefined : "Chỉ Level 4 có câu theo ngành."}>
            <Select
              id="q-industry"
              value={form.industry}
              placeholder="Chọn ngành"
              disabled={form.level !== 4}
              options={options(INDUSTRY_LABELS)}
              onChange={(event) => patch({ industry: event.target.value as Industry })}
            />
          </Field>
          <Field label="Học liệu của câu" htmlFor="q-asset" hint="Bắt buộc với câu hình ảnh hoặc video. Học viên chỉ thấy tệp này khi làm câu hỏi, trừ khi bật mục “phải học xong” bên dưới.">
            <Select
              id="q-asset"
              value={form.assetCode}
              placeholder="Không có"
              options={[{ value: "", label: "Không có" }, ...assetOptions]}
              onChange={(event) => patch({ assetCode: event.target.value })}
            />
          </Field>
          <QuestionMediaUpload
            releaseId={releaseId}
            questionCode={form.code}
            existingCodes={allAssets.map((asset) => asset.code)}
            disabled={readOnly}
            onUploaded={(asset) => {
              uploaded.current = [...uploaded.current, asset.code];
              setUploadedAssets((current) => [...current, asset]);
              patch({ assetCode: asset.code, format: asset.kind });
              onAssetsChanged();
            }}
          />
          <Field label="Video phải xem trước khi thi" htmlFor="q-required-asset" hint="Học viên xem hết video này mới được thi. Video được thêm vào danh sách học của cấp này.">
            <Select
              id="q-required-asset"
              value={form.requiredAssetCode}
              placeholder="Không có"
              options={[{ value: "", label: "Không có" }, ...videoOptions]}
              onChange={(event) => patch({ requiredAssetCode: event.target.value })}
            />
          </Field>
          <Field label="Phải xem ảnh ít nhất (giây)" htmlFor="q-seconds" hint="Chỉ dùng cho ảnh bắt buộc học.">
            <Input id="q-seconds" type="number" min={0} value={form.minSeconds} onChange={(event) => patch({ minSeconds: event.target.value })} />
          </Field>
          <Field label="Điểm của câu" htmlFor="q-points">
            <Input id="q-points" type="number" min={1} max={10} value={form.points} onChange={(event) => patch({ points: event.target.value })} />
          </Field>
        </div>
        <Switch
          id="q-required-study"
          checked={form.requiredStudy}
          onChange={(checked) => patch({ requiredStudy: checked })}
          label="Học viên phải học xong học liệu của câu này trước khi được thi"
          description="Bật: học liệu của câu được thêm vào danh sách học của cấp này. Tắt: học liệu chỉ hiện lúc làm bài."
        />
        <Field label="Nguồn hoặc căn cứ (không bắt buộc)" htmlFor="q-source">
          <Input id="q-source" value={form.source} maxLength={500} onChange={(event) => patch({ source: event.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Trạng thái duyệt (chỉ câu “Đã duyệt” mới được dùng khi xuất bản)"
            htmlFor="q-approval"
            hint={
              editing && form.approval === "approved"
                ? "Sửa nội dung câu đã duyệt sẽ đưa câu về “Chờ duyệt” nếu bạn không chọn lại trạng thái."
                : "Production chỉ dùng câu “Đã duyệt”."
            }
          >
            <Select
              id="q-approval"
              value={form.approval}
              placeholder="Chọn trạng thái"
              options={options(APPROVAL_LABELS)}
              onChange={(event) => patch({ approval: event.target.value as Approval })}
            />
          </Field>
          <Field label="Ghi chú nội bộ (học viên không thấy)" htmlFor="q-note">
            <Input id="q-note" value={form.note} maxLength={1000} onChange={(event) => patch({ note: event.target.value })} />
          </Field>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        ) : null}
      </fieldset>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={close} disabled={busy}>
            {readOnly ? "Đóng" : "Hủy"}
          </Button>
          {readOnly ? null : (
            <Button type="submit" loading={busy}>
              {editing ? "Lưu câu hỏi" : "Thêm câu hỏi"}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
