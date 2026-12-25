"use client";

import {
  featuredClientsInputSchema,
  type FeaturedClientDisplayMode,
  type FeaturedClientLogo,
  type FeaturedClientTab,
  type FeaturedClientsInput,
} from "@esg/shared";
import { Loader2, Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendJson } from "@/features/backoffice/lib/api";
import { useUnsavedWarning } from "@/features/backoffice/lib/use-unsaved-warning";

import { TabEditor } from "./tab-editor";

interface Payload {
  config: FeaturedClientsInput;
  updatedAt: string | null;
}

interface FeaturedClientsEditorProps {
  initial: FeaturedClientsInput;
  onSaved: (next: Payload) => void;
}

export interface NewLogo {
  name: string;
  logoUrl: string;
}

function uniqueId(prefix: string, taken: ReadonlySet<string>): string {
  let counter = taken.size + 1;
  while (taken.has(`${prefix}-${counter}`)) {
    counter += 1;
  }
  return `${prefix}-${counter}`;
}

function moveItem<T>(items: readonly T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) {
    return [...items];
  }
  const next = [...items];
  const [item] = next.splice(index, 1);
  if (item !== undefined) {
    next.splice(target, 0, item);
  }
  return next;
}

export function FeaturedClientsEditor({ initial, onSaved }: FeaturedClientsEditorProps) {
  const notify = useNotify();
  const [config, setConfig] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const dirty = JSON.stringify(config) !== JSON.stringify(saved);
  useUnsavedWarning(dirty);

  function changeTab(tabId: string, change: (tab: FeaturedClientTab) => FeaturedClientTab) {
    setConfig((current) => ({
      ...current,
      tabs: current.tabs.map((tab) => (tab.id === tabId ? change(tab) : tab)),
    }));
  }

  function addTab() {
    setConfig((current) => {
      const id = uniqueId("tab", new Set(current.tabs.map((tab) => tab.id)));
      return { ...current, tabs: [...current.tabs, { id, name: "", logos: [] }] };
    });
  }

  function moveTab(index: number, direction: -1 | 1) {
    setConfig((current) => ({ ...current, tabs: moveItem(current.tabs, index, direction) }));
  }

  function removeTab(tabId: string) {
    setConfig((current) => ({ ...current, tabs: current.tabs.filter((tab) => tab.id !== tabId) }));
  }

  function addLogos(tabId: string, items: readonly NewLogo[]) {
    setConfig((current) => {
      const taken = new Set(current.tabs.flatMap((tab) => tab.logos.map((logo) => logo.id)));
      const created: FeaturedClientLogo[] = [];
      for (const item of items) {
        const id = uniqueId("logo", taken);
        taken.add(id);
        created.push({ id, name: item.name, logoUrl: item.logoUrl });
      }
      return {
        ...current,
        tabs: current.tabs.map((tab) => (tab.id === tabId ? { ...tab, logos: [...tab.logos, ...created] } : tab)),
      };
    });
  }

  async function handleSave() {
    if (isSaving) {
      return;
    }
    setError(null);
    const parsed = featuredClientsInputSchema.safeParse(config);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const [root, tabIndex, key, logoIndex] = issue?.path ?? [];
      let where = "";
      if (root === "tabs" && typeof tabIndex === "number") {
        where = `Tab thứ ${tabIndex + 1}`;
        if (key === "logos" && typeof logoIndex === "number") {
          where += `, logo thứ ${logoIndex + 1}`;
        }
        where += ": ";
      }
      setError(`${where}${issue?.message ?? "Dữ liệu chưa hợp lệ."}`);
      return;
    }
    setIsSaving(true);
    try {
      const next = await sendJson<Payload>("PUT", "/admin/featured-clients", parsed.data);
      setConfig(next.config);
      setSaved(next.config);
      onSaved(next);
      notify("Đã lưu khách hàng và đối tác.");
    } catch (caught) {
      setError(errorMessage(caught, "Không lưu được khách hàng và đối tác."));
    } finally {
      setIsSaving(false);
    }
  }

  const modes: readonly { value: FeaturedClientDisplayMode; title: string; hint: string }[] = [
    {
      value: "tabs",
      title: "Chia tab theo ngành nghề",
      hint: "Khách hàng xem từng tab ngành nghề. Nên chọn khi đã có nhiều logo.",
    },
    {
      value: "all",
      title: "Hiện tất cả logo",
      hint: "Hiện toàn bộ logo cùng lúc, không chia tab, theo thứ tự các tab bên dưới. Nên chọn khi còn ít logo.",
    },
  ];

  return (
    <div className="space-y-4">
      <section aria-labelledby="clients-display" role="group" className="rounded-card border border-border bg-surface p-4">
        <h2 id="clients-display" className="text-base font-semibold">
          Giao diện trên trang web
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {modes.map((mode) => (
            <label
              key={mode.value}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-[:checked]:border-primary-700 has-[:checked]:bg-primary-50"
            >
              <input
                type="radio"
                name="featured-display-mode"
                value={mode.value}
                checked={config.displayMode === mode.value}
                onChange={() => setConfig((current) => ({ ...current, displayMode: mode.value }))}
                className="mt-1 size-4 accent-primary-700"
              />
              <span>
                <span className="block text-sm font-semibold">{mode.title}</span>
                <span className="mt-0.5 block text-sm text-muted">{mode.hint}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">
          Dù chọn giao diện nào, ở đây bạn vẫn quản lý logo theo tab ngành nghề và đổi thứ tự như bình thường.
        </p>
      </section>

      <section aria-labelledby="clients-tabs" className="space-y-3">
        <h2 id="clients-tabs" className="text-base font-semibold">
          Các tab ngành nghề
        </h2>
        {config.tabs.length === 0 ? <p className="text-sm text-muted">Chưa có tab nào.</p> : null}
        {config.tabs.map((tab, index) => (
          <TabEditor
            key={tab.id}
            tab={tab}
            index={index}
            total={config.tabs.length}
            onRename={(name) => changeTab(tab.id, (current) => ({ ...current, name }))}
            onMove={(direction) => moveTab(index, direction)}
            onRemove={() => removeTab(tab.id)}
            onAddLogos={(items) => addLogos(tab.id, items)}
            onChangeLogo={(logoId, patch) =>
              changeTab(tab.id, (current) => ({
                ...current,
                logos: current.logos.map((logo) => (logo.id === logoId ? { ...logo, ...patch } : logo)),
              }))
            }
            onMoveLogo={(position, direction) =>
              changeTab(tab.id, (current) => ({ ...current, logos: moveItem(current.logos, position, direction) }))
            }
            onRemoveLogo={(logoId) =>
              changeTab(tab.id, (current) => ({
                ...current,
                logos: current.logos.filter((logo) => logo.id !== logoId),
              }))
            }
          />
        ))}
        <Button
          variant="secondary"
          size="sm"
          onClick={addTab}
          leadingIcon={<Plus aria-hidden className="size-4" />}
        >
          Thêm tab ngành nghề
        </Button>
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
          {isSaving ? "Đang lưu..." : "Lưu khách hàng và đối tác"}
        </Button>
      </div>
    </div>
  );
}
