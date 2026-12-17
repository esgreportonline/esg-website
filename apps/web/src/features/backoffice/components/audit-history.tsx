"use client";

import { History } from "lucide-react";
import { createContext, useContext, useState } from "react";

import { Button, Input, Modal, Select } from "@/components/ui";

import { withQuery } from "../lib/api";
import { formatDateTime } from "../lib/dates";
import { useResource } from "../lib/use-resource";
import { Pagination } from "./data-table";
import { LoadError, Loading } from "./states";

export const AuditScopeContext = createContext<string | null>(null);

interface AuditActor {
  id: string;
  name: string;
  email: string;
}

interface AuditItem {
  id: string;
  createdAt: string;
  actorType: string;
  actor: AuditActor | null;
  action: string;
  actionLabel: string;
  entityId: string | null;
  meta: Record<string, unknown>;
}

interface AuditList {
  items: AuditItem[];
  total: number;
  actors: AuditActor[];
  actions: { value: string; label: string }[];
}

const PAGE = 20;
const ALL = "all";

const META_LABELS: Readonly<Record<string, string>> = {
  code: "Mã",
  fields: "Trường đã sửa",
  changed: "Trường đã sửa",
  version: "Phiên bản",
  from: "Từ phiên bản",
  section: "Mục",
  slug: "Đường dẫn",
  status: "Trạng thái",
  count: "Số lượng",
  approval: "Trạng thái duyệt",
  domain: "Nhóm năng lực",
  mime: "Loại tệp",
  size: "Dung lượng (byte)",
};

function metaText(meta: Record<string, unknown>): string {
  return Object.entries(meta)
    .filter(
      ([, value]) =>
        ["string", "number", "boolean"].includes(typeof value) ||
        Array.isArray(value),
    )
    .map(
      ([key, value]) =>
        `${META_LABELS[key] ?? key}: ${Array.isArray(value) ? value.join(", ") : String(value)}`,
    )
    .join(" · ");
}

function who(item: AuditItem): string {
  if (item.actor !== null) {
    return `${item.actor.name} (${item.actor.email})`;
  }
  return item.actorType === "user" ? "Học viên hoặc khách" : "Hệ thống";
}

function HistoryPanel({ scope }: { scope: string }) {
  const [page, setPage] = useState(1);
  const [actorId, setActorId] = useState(ALL);
  const [action, setAction] = useState(ALL);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const path = withQuery("/admin/audit", {
    scope,
    limit: PAGE,
    offset: (page - 1) * PAGE,
    actorId: actorId === ALL ? undefined : actorId,
    action: action === ALL ? undefined : action,
    from,
    to,
  });
  const { data, error, loading, reload } = useResource<AuditList>(path);

  function change(apply: () => void) {
    apply();
    setPage(1);
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-sm">
          <span className="font-semibold">Người thực hiện</span>
          <Select
            value={actorId}
            placeholder="Tất cả"
            onChange={(event) => change(() => setActorId(event.target.value))}
            options={[
              { value: ALL, label: "Tất cả" },
              ...(data?.actors ?? []).map((actor) => ({
                value: actor.id,
                label: `${actor.name} (${actor.email})`,
              })),
            ]}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-semibold">Hành động</span>
          <Select
            value={action}
            placeholder="Tất cả"
            onChange={(event) => change(() => setAction(event.target.value))}
            options={[
              { value: ALL, label: "Tất cả" },
              ...(data?.actions ?? []),
            ]}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-semibold">Từ ngày</span>
          <Input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => change(() => setFrom(event.target.value))}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-semibold">Đến ngày</span>
          <Input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => change(() => setTo(event.target.value))}
          />
        </label>
      </div>
      {error !== null && data === null ? (
        <LoadError error={error} onRetry={reload} />
      ) : data === null ? (
        <Loading rows={4} />
      ) : data.items.length === 0 ? (
        <p className="rounded-card border border-border p-6 text-center text-sm text-muted">
          Chưa có thao tác nào khớp với bộ lọc.
        </p>
      ) : (
        <ul
          aria-busy={loading}
          className={`divide-y divide-border rounded-card border border-border ${loading ? "opacity-60" : ""}`}
        >
          {data.items.map((item) => {
            const detail = metaText(item.meta);
            return (
              <li key={item.id} className="space-y-0.5 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-semibold">{item.actionLabel}</span>
                  <time
                    dateTime={item.createdAt}
                    className="text-xs text-muted"
                  >
                    {formatDateTime(item.createdAt)}
                  </time>
                </div>
                <p className="break-words text-muted">{who(item)}</p>
                {detail !== "" ? (
                  <p className="break-words text-xs text-muted">{detail}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {data !== null ? (
        <Pagination
          page={page}
          total={data.total}
          pageSize={PAGE}
          onChange={setPage}
        />
      ) : null}
    </div>
  );
}

export function AuditHistoryButton() {
  const scope = useContext(AuditScopeContext);
  const [open, setOpen] = useState(false);
  if (scope === null) {
    return null;
  }
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => setOpen(true)}
        leadingIcon={<History aria-hidden className="size-4" />}
      >
        Lịch sử
      </Button>
      {open ? (
        <Modal
          title="Lịch sử thao tác của mục này"
          size="md"
          onClose={() => setOpen(false)}
        >
          <HistoryPanel scope={scope} />
        </Modal>
      ) : null}
    </>
  );
}
