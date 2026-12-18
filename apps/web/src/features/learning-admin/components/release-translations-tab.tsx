"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui";
import { TranslationActions } from "@/features/about-admin/components/translation-actions";
import { TranslationDialog } from "@/features/about-admin/components/translation-dialog";
import {
  TRANSLATION_LOCALE_LABELS,
  type TranslationItem,
  type TranslationList,
  type TranslationLocale,
} from "@/features/about-admin/lib/translations";
import { Badge } from "@/features/backoffice/components/badge";
import {
  DataTable,
  Pagination,
} from "@/features/backoffice/components/data-table";
import {
  FilterBar,
  FilterSelect,
  SearchBox,
} from "@/features/backoffice/components/filters";
import {
  LoadError,
  Loading,
  Notice,
} from "@/features/backoffice/components/states";
import { withQuery } from "@/features/backoffice/lib/api";
import type { Tone } from "@/features/backoffice/lib/labels";
import { PAGE_SIZE } from "@/features/backoffice/lib/use-query-state";
import { useResource } from "@/features/backoffice/lib/use-resource";

const STATUS: Readonly<
  Record<TranslationItem["status"], { label: string; tone: Tone }>
> = {
  manual: { label: "Sửa tay", tone: "green" },
  glossary: { label: "Bảng thuật ngữ", tone: "blue" },
  auto: { label: "Dịch máy", tone: "gray" },
  missing: { label: "Chưa dịch", tone: "amber" },
};

const STATUS_FILTERS = [
  { value: "missing", label: "Chưa dịch" },
  { value: "auto", label: "Dịch máy" },
  { value: "manual", label: "Sửa tay" },
];

const LOCALE_OPTIONS = [
  { value: "fr", label: "Tiếng Pháp" },
  { value: "zh", label: "Tiếng Trung" },
];

function isLocale(value: string): value is TranslationLocale {
  return value in TRANSLATION_LOCALE_LABELS;
}

export function ReleaseTranslationsTab({
  releaseId,
  onChanged,
}: {
  releaseId: string;
  onChanged: () => void;
}) {
  const [locale, setLocale] = useState<TranslationLocale>("en");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<TranslationItem | null>(null);
  const list = useResource<TranslationList>(
    withQuery(`/admin/learning/releases/${releaseId}/translations`, {
      locale,
      status,
      q,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
  );

  function refresh() {
    list.reload();
    onChanged();
  }

  return (
    <div className="space-y-4">
      <p className="rounded-card border border-border bg-surface-muted p-3 text-sm text-muted">
        Đây là toàn bộ chữ học viên đọc trong phiên bản này: câu hỏi, đáp án,
        chủ đề ôn tập, tên và mô tả học liệu, đề bài và tiêu chí thực hành. Máy
        sẽ dịch sang Anh, Pháp, Trung; bạn có thể sửa tay từng đoạn và bản sửa
        tay luôn được ưu tiên. Đoạn nào chưa dịch sẽ hiện bằng tiếng Việt cho
        học viên. Bản dịch dùng chung cho mọi phiên bản, nên câu giống nhau chỉ
        phải dịch một lần.
      </p>
      {list.data && !list.data.configured ? (
        <Notice tone="warning">
          Máy chủ chưa có khóa dịch (<code>GEMINI_API_KEY</code> trong{" "}
          <code>apps/api/.env</code>), nên chỉ sửa tay được.
        </Notice>
      ) : null}
      <TranslationActions
        configured={list.data?.configured ?? false}
        onChanged={refresh}
      />
      <FilterBar
        active={q !== "" || status !== "" || locale !== "en"}
        onClear={() => {
          setQ("");
          setStatus("");
          setLocale("en");
          setPage(1);
        }}
      >
        <SearchBox
          value={q}
          placeholder="Tìm trong chữ nguồn hoặc bản dịch"
          onChange={(value) => {
            setQ(value);
            setPage(1);
          }}
        />
        <FilterSelect
          label="Ngôn ngữ"
          value={locale === "en" ? "" : locale}
          allLabel="Tiếng Anh"
          options={LOCALE_OPTIONS}
          onChange={(value) => {
            setLocale(isLocale(value) ? value : "en");
            setPage(1);
          }}
        />
        <FilterSelect
          label="Tình trạng"
          value={status}
          options={STATUS_FILTERS}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      </FilterBar>
      {list.error ? (
        <LoadError error={list.error} onRetry={list.reload} />
      ) : null}
      {list.data ? (
        <>
          <DataTable
            label="Bản dịch của phiên bản"
            rows={list.data.items}
            rowKey={(item) => item.sourceHash}
            busy={list.loading}
            empty={
              status || q
                ? "Không có đoạn nào khớp bộ lọc."
                : "Phiên bản này chưa có chữ nào cần dịch."
            }
            columns={[
              {
                header: "Tiếng Việt",
                className: "w-2/5",
                cell: (item) => (
                  <p className="line-clamp-4 break-words">{item.sourceText}</p>
                ),
              },
              {
                header: "Bản dịch đang dùng",
                className: "w-2/5",
                cell: (item) => (
                  <p lang={locale} className="line-clamp-4 break-words">
                    {item.manualText ?? item.glossaryText ?? item.autoText}
                  </p>
                ),
              },
              {
                header: "Tình trạng",
                cell: (item) => (
                  <div className="space-y-1">
                    <Badge tone={STATUS[item.status].tone}>
                      {STATUS[item.status].label}
                    </Badge>
                    {item.status === "missing" && item.failedAttempts > 0 ? (
                      <div className="text-xs text-danger-600">
                        Lỗi {item.failedAttempts} lần
                      </div>
                    ) : null}
                  </div>
                ),
              },
              {
                header: <span className="sr-only">Thao tác</span>,
                className: "text-right",
                cell: (item) => (
                  <Button
                    variant="secondary"
                    size="sm"
                    leadingIcon={<Pencil aria-hidden className="size-3.5" />}
                    onClick={() => setEditing(item)}
                  >
                    Sửa
                  </Button>
                ),
              },
            ]}
          />
          <Pagination page={page} total={list.data.total} onChange={setPage} />
        </>
      ) : list.loading ? (
        <Loading />
      ) : null}
      {editing ? (
        <TranslationDialog
          item={editing}
          locale={locale}
          localeLabel={TRANSLATION_LOCALE_LABELS[locale]}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}
