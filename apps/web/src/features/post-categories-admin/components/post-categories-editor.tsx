"use client";

import {
  POST_CATEGORY_MAX_PER_SECTION,
  postCategoriesInputSchema,
  type PostCategoriesBySection,
  type PostSection,
} from "@esg/shared";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2, Undo2 } from "lucide-react";
import { useRef, useState } from "react";

import { Button, Card, IconButton, Input, Select } from "@/components/ui";
import { SECTION_LABELS } from "@/features/about/constants";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendJson } from "@/features/backoffice/lib/api";
import { useUnsavedWarning } from "@/features/backoffice/lib/use-unsaved-warning";

interface Row {
  key: string;
  id: string | null;
  name: string;
  postCount: number;
}

interface SectionState {
  rows: Row[];
  removed: Row[];
}

type EditorState = Record<PostSection, SectionState>;
type MoveTargets = Record<string, string>;

const SECTIONS: readonly PostSection[] = ["thanh-tuu", "tin-tuc"];

function fromServer(data: PostCategoriesBySection): EditorState {
  const build = (section: PostSection): SectionState => ({
    rows: data[section].map((entry) => ({
      key: entry.id,
      id: entry.id,
      name: entry.name,
      postCount: entry.postCount,
    })),
    removed: [],
  });
  return { "thanh-tuu": build("thanh-tuu"), "tin-tuc": build("tin-tuc") };
}

function serialize(state: EditorState, targets: MoveTargets): string {
  return JSON.stringify([
    SECTIONS.map((section) => [
      state[section].rows.map((row) => [row.id, row.name]),
      state[section].removed.map((row) => row.id),
    ]),
    targets,
  ]);
}

interface PostCategoriesEditorProps {
  initial: PostCategoriesBySection;
  onSaved: (next: PostCategoriesBySection) => void;
}

export function PostCategoriesEditor({ initial, onSaved }: PostCategoriesEditorProps) {
  const notify = useNotify();
  const [state, setState] = useState(() => fromServer(initial));
  const [targets, setTargets] = useState<MoveTargets>({});
  const [savedKey, setSavedKey] = useState(() => serialize(fromServer(initial), {}));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const counter = useRef(0);
  const dirty = serialize(state, targets) !== savedKey;
  useUnsavedWarning(dirty);

  function update(section: PostSection, change: (current: SectionState) => SectionState) {
    setState((current) => ({ ...current, [section]: change(current[section]) }));
  }

  function add(section: PostSection) {
    counter.current += 1;
    const key = `new-${counter.current}`;
    update(section, (current) => ({
      ...current,
      rows: [...current.rows, { key, id: null, name: "", postCount: 0 }],
    }));
  }

  function rename(section: PostSection, key: string, name: string) {
    update(section, (current) => ({
      ...current,
      rows: current.rows.map((row) => (row.key === key ? { ...row, name } : row)),
    }));
  }

  function move(section: PostSection, index: number, direction: -1 | 1) {
    update(section, (current) => {
      const target = index + direction;
      if (target < 0 || target >= current.rows.length) {
        return current;
      }
      const rows = [...current.rows];
      const [item] = rows.splice(index, 1);
      if (item !== undefined) {
        rows.splice(target, 0, item);
      }
      return { ...current, rows };
    });
  }

  function remove(section: PostSection, key: string) {
    update(section, (current) => {
      const row = current.rows.find((entry) => entry.key === key);
      if (row === undefined) {
        return current;
      }
      return {
        rows: current.rows.filter((entry) => entry.key !== key),
        removed: row.id === null ? current.removed : [...current.removed, row],
      };
    });
  }

  function restore(section: PostSection, key: string) {
    update(section, (current) => {
      const row = current.removed.find((entry) => entry.key === key);
      if (row === undefined) {
        return current;
      }
      return {
        rows: [...current.rows, row],
        removed: current.removed.filter((entry) => entry.key !== key),
      };
    });
    setTargets((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function handleSave() {
    if (isSaving) {
      return;
    }
    setError(null);
    const moves: Record<string, string> = {};
    for (const section of SECTIONS) {
      for (const row of state[section].removed) {
        if (row.id === null || row.postCount === 0) {
          continue;
        }
        const target = targets[row.key];
        if (target === undefined || !state[section].rows.some((entry) => entry.id === target)) {
          setError(
            `Chuyên mục "${row.name}" đang có ${row.postCount} bài. Hãy chọn chuyên mục để chuyển bài sang, hoặc bấm Khôi phục.`,
          );
          return;
        }
        moves[row.id] = target;
      }
    }
    const payload = {
      sections: {
        "thanh-tuu": state["thanh-tuu"].rows.map((row) => ({
          ...(row.id === null ? {} : { id: row.id }),
          name: row.name,
        })),
        "tin-tuc": state["tin-tuc"].rows.map((row) => ({
          ...(row.id === null ? {} : { id: row.id }),
          name: row.name,
        })),
      },
      moves,
    };
    const parsed = postCategoriesInputSchema.safeParse(payload);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const [, section, index] = issue?.path ?? [];
      const label =
        section === "thanh-tuu" || section === "tin-tuc" ? SECTION_LABELS[section] : "";
      const where = label !== "" && typeof index === "number" ? `${label}, chuyên mục thứ ${index + 1}: ` : "";
      setError(`${where}${issue?.message ?? "Dữ liệu chưa hợp lệ."}`);
      return;
    }
    setIsSaving(true);
    try {
      const next = await sendJson<PostCategoriesBySection>("PUT", "/admin/post-categories", parsed.data);
      const fresh = fromServer(next);
      setState(fresh);
      setTargets({});
      setSavedKey(serialize(fresh, {}));
      onSaved(next);
      notify("Đã lưu chuyên mục bài viết.");
    } catch (caught) {
      setError(errorMessage(caught, "Không lưu được chuyên mục bài viết."));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {SECTIONS.map((section) => {
        const current = state[section];
        const keptTargets = current.rows.filter((row) => row.id !== null);
        return (
          <Card key={section} className="space-y-3 p-4">
            <h2 className="text-base font-semibold">Mục {SECTION_LABELS[section]}</h2>
            <ul className="space-y-2">
              {current.rows.map((row, index) => (
                <li key={row.key} className="flex items-center gap-2">
                  <Input
                    aria-label={`Tên chuyên mục thứ ${index + 1} của mục ${SECTION_LABELS[section]}`}
                    value={row.name}
                    maxLength={60}
                    placeholder="Tên chuyên mục"
                    onChange={(event) => rename(section, row.key, event.target.value)}
                  />
                  <span className="hidden w-20 shrink-0 text-right text-xs text-muted sm:block">
                    {row.id === null ? "Mới" : `${row.postCount} bài`}
                  </span>
                  <IconButton label="Chuyển lên" disabled={index === 0} onClick={() => move(section, index, -1)}>
                    <ArrowUp aria-hidden className="size-4" />
                  </IconButton>
                  <IconButton
                    label="Chuyển xuống"
                    disabled={index === current.rows.length - 1}
                    onClick={() => move(section, index, 1)}
                  >
                    <ArrowDown aria-hidden className="size-4" />
                  </IconButton>
                  <IconButton
                    label="Xóa chuyên mục"
                    tone="danger"
                    disabled={current.rows.length <= 1}
                    onClick={() => remove(section, row.key)}
                  >
                    <Trash2 aria-hidden className="size-4" />
                  </IconButton>
                </li>
              ))}
            </ul>
            <Button
              variant="secondary"
              size="sm"
              disabled={current.rows.length >= POST_CATEGORY_MAX_PER_SECTION}
              onClick={() => add(section)}
              leadingIcon={<Plus aria-hidden className="size-4" />}
            >
              Thêm chuyên mục
            </Button>
            {current.removed.length > 0 ? (
              <div className="space-y-2 rounded-lg border border-border bg-surface-muted p-3">
                <p className="text-sm font-semibold">Sẽ xóa khi bấm Lưu</p>
                <ul className="space-y-2">
                  {current.removed.map((row) => (
                    <li key={row.key} className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium">{row.name}</span>
                      {row.postCount > 0 ? (
                        <>
                          <span className="text-muted">({row.postCount} bài) chuyển sang</span>
                          <div className="w-56">
                            <Select
                              aria-label={`Chuyên mục nhận bài của ${row.name}`}
                              options={keptTargets.map((entry) => ({
                                value: entry.id ?? "",
                                label: entry.name || "(chưa đặt tên)",
                              }))}
                              placeholder="Chọn chuyên mục"
                              value={targets[row.key] ?? ""}
                              onChange={(event) =>
                                setTargets((existing) => ({ ...existing, [row.key]: event.target.value }))
                              }
                            />
                          </div>
                        </>
                      ) : (
                        <span className="text-muted">(chưa có bài)</span>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => restore(section, row.key)}
                        leadingIcon={<Undo2 aria-hidden className="size-4" />}
                      >
                        Khôi phục
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>
        );
      })}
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
          {isSaving ? "Đang lưu..." : "Lưu chuyên mục"}
        </Button>
      </div>
    </div>
  );
}
