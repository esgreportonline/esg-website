"use client";

import {
  REFERENCE_GROUP_CODES,
  REFERENCE_MAX_GENERAL,
  REFERENCE_MAX_GROUP,
  REFERENCE_MAX_STANDARDS,
  REFERENCE_MAX_STRIP,
  referenceStandardsInputSchema,
  type ReferenceGroupCode,
  type ReferenceStandard,
  type ReferenceStandardsInput,
} from "@esg/shared";
import { Loader2, Plus } from "lucide-react";
import { useState } from "react";

import { Button, Card, Field, Input } from "@/components/ui";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendJson } from "@/features/backoffice/lib/api";
import { useUnsavedWarning } from "@/features/backoffice/lib/use-unsaved-warning";

import { PlacementEditor } from "./placement-editor";
import { StandardEditor } from "./standard-editor";

interface Payload {
  config: ReferenceStandardsInput;
  updatedAt: string | null;
}

interface ReferenceStandardsEditorProps {
  initial: ReferenceStandardsInput;
  onSaved: (next: Payload) => void;
}

const GROUP_LABELS: Readonly<Record<ReferenceGroupCode, string>> = {
  E: "Nhóm Môi trường",
  S: "Nhóm Xã hội",
  G: "Nhóm Quản trị",
};

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
}

function newId(taken: ReadonlySet<string>): string {
  let counter = taken.size + 1;
  while (taken.has(`chuan-${counter}`)) {
    counter += 1;
  }
  return `chuan-${counter}`;
}

export function ReferenceStandardsEditor({ initial, onSaved }: ReferenceStandardsEditorProps) {
  const notify = useNotify();
  const [config, setConfig] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const dirty = JSON.stringify(config) !== JSON.stringify(saved);
  useUnsavedWarning(dirty);

  function updateStandard(id: string, patch: Partial<ReferenceStandard>) {
    setConfig((current) => ({
      ...current,
      standards: current.standards.map((standard) => (standard.id === id ? { ...standard, ...patch } : standard)),
    }));
  }

  function moveStandard(index: number, direction: -1 | 1) {
    setConfig((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.standards.length) {
        return current;
      }
      const standards = [...current.standards];
      const [item] = standards.splice(index, 1);
      if (item) {
        standards.splice(target, 0, item);
      }
      return { ...current, standards };
    });
  }

  function removeStandard(id: string) {
    setConfig((current) => ({
      standards: current.standards.filter((standard) => standard.id !== id),
      general: current.general.filter((item) => item !== id),
      strip: current.strip.filter((item) => item !== id),
      groups: {
        E: { ...current.groups.E, ids: current.groups.E.ids.filter((item) => item !== id) },
        S: { ...current.groups.S, ids: current.groups.S.ids.filter((item) => item !== id) },
        G: { ...current.groups.G, ids: current.groups.G.ids.filter((item) => item !== id) },
      },
    }));
  }

  function addStandard() {
    setConfig((current) => {
      const taken = new Set(current.standards.map((standard) => standard.id));
      const id = newId(taken);
      return {
        ...current,
        standards: [
          ...current.standards,
          { id, name: "", subtitle: "", description: "", logoUrl: "", overview: "", scope: "", benefits: "", links: [] },
        ],
      };
    });
  }

  function withSlugIds(input: ReferenceStandardsInput): ReferenceStandardsInput {
    const taken = new Set<string>();
    const renames = new Map<string, string>();
    const standards = input.standards.map((standard) => {
      if (!/^chuan-\d+$/.test(standard.id)) {
        taken.add(standard.id);
        return standard;
      }
      const base = slugify(standard.name);
      let candidate = base === "" ? standard.id : base;
      let counter = 2;
      while (taken.has(candidate) || input.standards.some((other) => other !== standard && other.id === candidate)) {
        candidate = `${base}-${counter}`;
        counter += 1;
      }
      taken.add(candidate);
      renames.set(standard.id, candidate);
      return { ...standard, id: candidate };
    });
    const rename = (ids: string[]): string[] => ids.map((id) => renames.get(id) ?? id);
    return {
      standards,
      general: rename(input.general),
      strip: rename(input.strip),
      groups: {
        E: { ...input.groups.E, ids: rename(input.groups.E.ids) },
        S: { ...input.groups.S, ids: rename(input.groups.S.ids) },
        G: { ...input.groups.G, ids: rename(input.groups.G.ids) },
      },
    };
  }

  async function handleSave() {
    if (isSaving) {
      return;
    }
    setError(null);
    const prepared = withSlugIds(config);
    const parsed = referenceStandardsInputSchema.safeParse(prepared);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path[0] === "standards" && typeof issue.path[1] === "number" ? `Chuẩn thứ ${issue.path[1] + 1}: ` : "";
      setError(`${where}${issue?.message ?? "Dữ liệu chưa hợp lệ."}`);
      return;
    }
    setIsSaving(true);
    try {
      const next = await sendJson<Payload>("PUT", "/admin/reference-standards", parsed.data);
      setConfig(next.config);
      setSaved(next.config);
      onSaved(next);
      notify("Đã lưu chuẩn tham chiếu.");
    } catch (caught) {
      setError(errorMessage(caught, "Không lưu được chuẩn tham chiếu."));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <section aria-labelledby="ref-list" className="space-y-3">
        <h2 id="ref-list" className="text-base font-semibold">
          1. Danh sách chuẩn
        </h2>
        {config.standards.length === 0 ? <p className="text-sm text-muted">Chưa có chuẩn nào.</p> : null}
        {config.standards.map((standard, index) => (
          <StandardEditor
            key={standard.id}
            standard={standard}
            index={index}
            total={config.standards.length}
            onChange={(patch) => updateStandard(standard.id, patch)}
            onMove={(direction) => moveStandard(index, direction)}
            onRemove={() => removeStandard(standard.id)}
          />
        ))}
        <Button
          variant="secondary"
          size="sm"
          disabled={config.standards.length >= REFERENCE_MAX_STANDARDS}
          onClick={addStandard}
          leadingIcon={<Plus aria-hidden className="size-4" />}
        >
          Thêm chuẩn
        </Button>
      </section>

      <section aria-labelledby="ref-place" className="space-y-3">
        <h2 id="ref-place" className="text-base font-semibold">
          2. Vị trí hiển thị
        </h2>
        <Card className="space-y-6 p-5">
          <PlacementEditor
            title="Dòng dưới phần giới thiệu"
            hint="Chỉ có logo, nhỏ gọn (thường 3 logo: GRI, OECD, UN Global Compact)."
            standards={config.standards}
            ids={config.general}
            max={REFERENCE_MAX_GENERAL}
            onChange={(ids) => setConfig((current) => ({ ...current, general: ids }))}
          />
          <PlacementEditor
            title="Dải Chuẩn & khung tham chiếu ESG"
            hint="Logo kèm tên đầy đủ, nằm đầu thẻ Bộ câu hỏi đánh giá ESG. Nút Tìm hiểu chi tiết các chuẩn mở khung thông tin của các chuẩn này."
            standards={config.standards}
            ids={config.strip}
            max={REFERENCE_MAX_STRIP}
            onChange={(ids) => setConfig((current) => ({ ...current, strip: ids }))}
          />
          {REFERENCE_GROUP_CODES.map((code) => (
            <div key={code} className="space-y-3">
              <PlacementEditor
                title={GROUP_LABELS[code]}
                hint="Hiện khi người dùng chọn tab này; mỗi hàng 5 logo, hàng thiếu tự căn giữa."
                standards={config.standards}
                ids={config.groups[code].ids}
                max={REFERENCE_MAX_GROUP}
                onChange={(ids) =>
                  setConfig((current) => ({
                    ...current,
                    groups: { ...current.groups, [code]: { ...current.groups[code], ids } },
                  }))
                }
              />
              <Field label={`Tham chiếu bổ sung (${GROUP_LABELS[code]})`} htmlFor={`ref-extra-${code}`}>
                <Input
                  id={`ref-extra-${code}`}
                  value={config.groups[code].extra}
                  onChange={(event) =>
                    setConfig((current) => ({
                      ...current,
                      groups: { ...current.groups, [code]: { ...current.groups[code], extra: event.target.value } },
                    }))
                  }
                  placeholder="Ví dụ: ISO 14001, ISO 14064"
                />
              </Field>
            </div>
          ))}
        </Card>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div aria-live="polite" className="text-sm">
          {error ? (
            <span role="alert" className="text-danger-600">
              {error}
            </span>
          ) : dirty ? (
            <span className="text-muted">Có thay đổi chưa lưu.</span>
          ) : null}
        </div>
        <Button
          disabled={isSaving || !dirty}
          onClick={() => void handleSave()}
          leadingIcon={isSaving ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
        >
          {isSaving ? "Đang lưu..." : "Lưu chuẩn tham chiếu"}
        </Button>
      </div>
    </div>
  );
}
