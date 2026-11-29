"use client";

import { Download } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui";

import { downloadFile, errorMessage } from "../../lib/api";
import { formatDateTime } from "../../lib/dates";
import {
  EXPORT_STATUS_LABELS,
  REPORT_LANGUAGE_LABELS,
} from "../../lib/labels";
import type { CustomerReportExport } from "../../lib/types";
import { Badge } from "../badge";
import { DataTable } from "../data-table";
import { useNotify } from "../toast";

const FORMATS = [
  { format: "pdf", label: "Tải PDF", name: "PDF" },
  { format: "docx", label: "Tải Word", name: "Word" },
] as const;

type Format = (typeof FORMATS)[number]["format"];

export function ReportExports({
  companyId,
  rows,
}: {
  companyId: string;
  rows: readonly CustomerReportExport[];
}) {
  const notify = useNotify();
  const [busy, setBusy] = useState<string | null>(null);

  async function download(row: CustomerReportExport, format: Format) {
    setBusy(`${row.exportId}:${format}`);
    try {
      await downloadFile(
        `/admin/customers/${companyId}/exports/${row.exportId}/files/${format}`,
        `${row.reportCode}-${row.exportId}.${format}`,
      );
    } catch (caught) {
      notify(errorMessage(caught, "Không tải được tệp."), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-2">
      <div>
        <h2 className="text-base">Báo cáo đã xuất</h2>
        <p className="text-sm text-muted">
          Mỗi báo cáo giữ 5 lần xuất mới nhất. Lần xuất chưa gắn với email đã
          xác minh sẽ bị xóa sau 24 giờ. Mỗi lượt tải được ghi vào nhật ký.
        </p>
      </div>
      <DataTable
        label="Báo cáo đã xuất"
        minWidth="min-w-160"
        rows={rows}
        rowKey={(row) => row.exportId}
        empty="Chưa có lần xuất nào còn được lưu."
        columns={[
          {
            header: "Ngày xuất",
            cell: (row) => (
              <div className="space-y-1">
                <div>{formatDateTime(row.createdAt)}</div>
                {row.expiresAt === null ? null : (
                  <Badge tone="amber">
                    Xóa sau {formatDateTime(row.expiresAt)}
                  </Badge>
                )}
              </div>
            ),
          },
          {
            header: "Mã báo cáo",
            cell: (row) => (
              <div>
                <div>{row.reportCode}</div>
                <div className="text-xs text-muted">{row.exportId}</div>
              </div>
            ),
          },
          {
            header: "Nội dung",
            cell: (row) => (
              <div>
                <div>{EXPORT_STATUS_LABELS[row.status]}</div>
                <div className="text-xs text-muted">
                  {REPORT_LANGUAGE_LABELS[row.locale]}
                </div>
              </div>
            ),
          },
          {
            header: "Tải về",
            cell: (row) => (
              <div className="flex flex-wrap gap-2">
                {FORMATS.filter((item) => row[item.format]).map((item) => (
                  <Button
                    key={item.format}
                    variant="secondary"
                    size="sm"
                    aria-label={`Tải ${item.name} của bản xuất ${row.exportId}`}
                    disabled={busy !== null}
                    loading={busy === `${row.exportId}:${item.format}`}
                    leadingIcon={<Download aria-hidden className="size-4" />}
                    onClick={() => void download(row, item.format)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            ),
          },
        ]}
      />
    </section>
  );
}
