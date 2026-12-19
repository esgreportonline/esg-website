"use client";

import type { ReferenceStandard } from "@esg/shared";
import { ArrowDown, ArrowUp, X } from "lucide-react";

import { IconButton, Select } from "@/components/ui";

interface PlacementEditorProps {
  title: string;
  hint: string;
  standards: readonly ReferenceStandard[];
  ids: readonly string[];
  max: number;
  onChange: (ids: string[]) => void;
}

export function PlacementEditor({ title, hint, standards, ids, max, onChange }: PlacementEditorProps) {
  const byId = new Map(standards.map((standard) => [standard.id, standard]));
  const available = standards.filter((standard) => !ids.includes(standard.id));

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= ids.length) {
      return;
    }
    const next = [...ids];
    const [item] = next.splice(index, 1);
    if (item !== undefined) {
      next.splice(target, 0, item);
    }
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      {ids.length === 0 ? <p className="text-sm text-muted">Chưa chọn chuẩn nào.</p> : null}
      <ul className="space-y-1.5">
        {ids.map((id, index) => {
          const standard = byId.get(id);
          return (
            <li key={id} className="flex items-center justify-between gap-2 rounded-control border border-border px-3 py-1.5">
              <span className="flex min-w-0 items-center gap-2 text-sm">
                {standard?.logoUrl ? (
                  <img src={standard.logoUrl} alt="" className="h-6 w-10 shrink-0 object-contain" />
                ) : (
                  <span className="h-6 w-10 shrink-0 rounded-sm bg-surface-muted" />
                )}
                <span className="truncate">{standard?.name ?? id}</span>
              </span>
              <span className="flex shrink-0">
                <IconButton label="Chuyển lên" disabled={index === 0} onClick={() => move(index, -1)}>
                  <ArrowUp aria-hidden className="size-4" />
                </IconButton>
                <IconButton label="Chuyển xuống" disabled={index === ids.length - 1} onClick={() => move(index, 1)}>
                  <ArrowDown aria-hidden className="size-4" />
                </IconButton>
                <IconButton label="Bỏ khỏi khu này" tone="danger" onClick={() => onChange(ids.filter((item) => item !== id))}>
                  <X aria-hidden className="size-4" />
                </IconButton>
              </span>
            </li>
          );
        })}
      </ul>
      {ids.length < max && available.length > 0 ? (
        <Select
          aria-label={`Thêm chuẩn vào ${title}`}
          value=""
          placeholder="Thêm chuẩn vào khu này..."
          options={available.map((standard) => ({ value: standard.id, label: standard.name }))}
          onChange={(event) => {
            if (event.target.value !== "") {
              onChange([...ids, event.target.value]);
            }
          }}
        />
      ) : null}
    </div>
  );
}
