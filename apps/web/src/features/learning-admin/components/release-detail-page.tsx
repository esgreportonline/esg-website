"use client";

import { Copy, Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui";
import { Badge } from "@/features/backoffice/components/badge";
import { ConfirmDialog } from "@/features/backoffice/components/confirm-dialog";
import { DataTable } from "@/features/backoffice/components/data-table";
import { PageHeader } from "@/features/backoffice/components/page-header";
import { LoadError, Loading } from "@/features/backoffice/components/states";
import { useNotify } from "@/features/backoffice/components/toast";
import { downloadFile, errorMessage, sendJson } from "@/features/backoffice/lib/api";
import { useResource } from "@/features/backoffice/lib/use-resource";
import { cn } from "@/lib/cn";

import { RELEASE_STATUS_LABELS, RELEASE_STATUS_TONES, type ReleaseDetail } from "../types";
import { IssueList } from "./issue-list";
import { ReleaseAssetsTab } from "./release-assets-tab";
import { ReleaseConfigTab } from "./release-config-tab";
import { ReleasePracticeTab } from "./release-practice-tab";
import { ReleaseQuestionsTab } from "./release-questions-tab";
import { ReleaseTranslationsTab } from "./release-translations-tab";
import { StudyPreview } from "./study-preview";

type TabKey = "overview" | "questions" | "assets" | "practice" | "translations" | "config";

const TABS: readonly { key: TabKey; label: string }[] = [
  { key: "overview", label: "Tổng quan" },
  { key: "questions", label: "Câu hỏi" },
  { key: "assets", label: "Học liệu" },
  { key: "practice", label: "Thực hành" },
  { key: "translations", label: "Bản dịch" },
  { key: "config", label: "Cấu hình" },
];

export function ReleaseDetailPage({ id }: { id: string }) {
  const router = useRouter();
  const notify = useNotify();
  const resource = useResource<ReleaseDetail>(`/admin/learning/releases/${id}`);
  const [tab, setTab] = useState<TabKey>("overview");
  const [publishing, setPublishing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [exporting, setExporting] = useState(false);
  const detail = resource.data;
  const isDraft = detail?.release.status === "draft";
  const blocked = (detail?.issues ?? []).some((issue) => issue.severity === "error");

  async function publish() {
    await sendJson("POST", `/admin/learning/releases/${id}/publish`);
    setPublishing(false);
    notify("Đã xuất bản. Học viên thấy nội dung mới ngay.");
    resource.reload();
  }

  async function remove() {
    await sendJson("DELETE", `/admin/learning/releases/${id}`);
    notify("Đã xóa bản nháp.");
    router.push("/quan-tri/hoc-tap");
  }

  async function clone() {
    const created = await sendJson<{ id: string; version: string }>("POST", `/admin/learning/releases/${id}/clone`, {});
    setCloning(false);
    notify(`Đã tạo bản nháp ${created.version}.`);
    router.push(`/quan-tri/hoc-tap/${created.id}`);
  }

  async function exportFile() {
    setExporting(true);
    try {
      await downloadFile(`/admin/learning/releases/${id}/export`, "noi-dung-hoc.xlsx");
    } catch (caught) {
      notify(errorMessage(caught, "Không xuất được file."), "error");
    }
    setExporting(false);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        back={{ href: "/quan-tri/hoc-tap", label: "Các phiên bản" }}
        title={detail ? `Nội dung học ${detail.release.version}` : "Nội dung học"}
        description={
          detail ? (
            <Badge tone={RELEASE_STATUS_TONES[detail.release.status]}>
              {RELEASE_STATUS_LABELS[detail.release.status]}
            </Badge>
          ) : null
        }
        actions={
          detail ? (
            <>
              <Button
                variant="secondary"
                loading={exporting}
                leadingIcon={<Download aria-hidden className="size-4" />}
                onClick={() => void exportFile()}
              >
                Tải Excel
              </Button>
              {isDraft ? (
                <>
                  <Button variant="secondary" onClick={() => setRemoving(true)}>
                    Xóa bản nháp
                  </Button>
                  <Button disabled={blocked} onClick={() => setPublishing(true)}>
                    Xuất bản
                  </Button>
                </>
              ) : (
                <Button leadingIcon={<Copy aria-hidden className="size-4" />} onClick={() => setCloning(true)}>
                  Tạo bản nháp để sửa
                </Button>
              )}
            </>
          ) : null
        }
      />
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.loading && !detail ? <Loading rows={4} /> : null}
      {detail ? (
        <>
          {detail.allowPending ? (
            <p className="rounded-card border border-[#ecd9ac] bg-warning-50 p-3 text-sm">
              Môi trường thử: được dùng câu “Chờ duyệt” và thiếu nhóm năng lực. Production không cho phép.
            </p>
          ) : null}
          {isDraft ? null : (
            <p className="rounded-card border border-border bg-surface-muted p-3 text-sm text-muted">
              Bản này đã xuất bản hoặc lưu trữ nên chỉ xem. Bấm “Tạo bản nháp để sửa” để sao chép nội dung và học liệu sang bản nháp mới.
            </p>
          )}
          <div role="tablist" aria-label="Nội dung phiên bản" className="flex gap-1 overflow-x-auto border-b border-border">
            {TABS.map((item) => (
              <button
                key={item.key}
                id={`tab-${item.key}`}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                aria-controls={`panel-${item.key}`}
                onClick={() => setTab(item.key)}
                className={cn(
                  "min-h-10 shrink-0 border-b-2 px-4 text-sm font-medium transition-colors",
                  tab === item.key
                    ? "border-primary-700 text-primary-800"
                    : "border-transparent text-muted hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="space-y-4">
            {tab === "overview" ? (
              <>
                <IssueList issues={detail.issues} />
                <DataTable
                  label="Câu hỏi theo cấp"
                  rows={detail.levels}
                  rowKey={(row) => String(row.level)}
                  empty=""
                  minWidth="min-w-160"
                  columns={[
                    {
                      header: "Cấp",
                      cell: (row) => (
                        <>
                          Level {row.level}
                          {detail.config.openLevels.includes(row.level) ? (
                            <div className="text-xs text-primary-700">Đang mở</div>
                          ) : (
                            <div className="text-xs text-muted">Chưa mở</div>
                          )}
                        </>
                      ),
                    },
                    { header: "Tổng số câu", cell: (row) => row.total },
                    { header: "Câu kiến thức ESG", cell: (row) => row.esg },
                    { header: "Câu cách dùng nền tảng", cell: (row) => row.platform },
                    { header: "Câu đã duyệt", cell: (row) => `${row.approved}/${row.total}` },
                    { header: "Thiếu nhóm năng lực", cell: (row) => row.withoutDomain },
                  ]}
                />
                <StudyPreview detail={detail} />
              </>
            ) : null}
            {tab === "questions" ? (
              <ReleaseQuestionsTab releaseId={id} editable={isDraft} assets={detail.assets} onChanged={resource.reload} />
            ) : null}
            {tab === "assets" ? (
              <ReleaseAssetsTab releaseId={id} editable={isDraft} assets={detail.assets} onChanged={resource.reload} />
            ) : null}
            {tab === "practice" ? (
              <ReleasePracticeTab
                releaseId={id}
                editable={isDraft}
                tasks={detail.config.practiceTasks}
                openLevels={detail.config.openLevels}
                onChanged={resource.reload}
              />
            ) : null}
            {tab === "translations" ? <ReleaseTranslationsTab releaseId={id} onChanged={resource.reload} /> : null}
            {tab === "config" ? (
              <ReleaseConfigTab
                key={JSON.stringify(detail.config)}
                releaseId={id}
                editable={isDraft}
                config={detail.config}
                onChanged={resource.reload}
              />
            ) : null}
          </div>
        </>
      ) : null}
      {publishing ? (
        <ConfirmDialog
          title="Xuất bản nội dung học?"
          confirmLabel="Xuất bản"
          busyLabel="Đang xuất bản..."
          tone="primary"
          onConfirm={publish}
          onCancel={() => setPublishing(false)}
        >
          Bản này sẽ thay bản đang dùng. Tiến độ xem/đọc của học viên được giữ nếu học liệu không đổi.
        </ConfirmDialog>
      ) : null}
      {removing ? (
        <ConfirmDialog
          title="Xóa bản nháp?"
          confirmLabel="Xóa bản nháp"
          busyLabel="Đang xóa..."
          onConfirm={remove}
          onCancel={() => setRemoving(false)}
        >
          Bản nháp và các tệp học liệu chỉ thuộc bản này sẽ bị xóa.
        </ConfirmDialog>
      ) : null}
      {cloning ? (
        <ConfirmDialog
          title="Tạo bản nháp để sửa?"
          confirmLabel="Tạo bản nháp"
          busyLabel="Đang tạo..."
          tone="primary"
          onConfirm={clone}
          onCancel={() => setCloning(false)}
        >
          Nội dung, cấu hình và học liệu của bản này được sao chép sang một bản nháp mới. Học viên vẫn dùng bản đang xuất bản cho tới khi bạn xuất bản bản nháp.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
