"use client";

import { ChevronDown, FileDown, FileText, Info, LoaderCircle } from "lucide-react";

import { Button, Modal } from "@/components/ui";
import { EmailOtpForm } from "@/features/account";
import { useT } from "@/features/locale";

import type { DraftJumpTarget, DraftReason } from "../lib/report-draft-state";
import type { ReportFormat } from "../lib/report-file-name";

export interface RejectedEvidenceItem {
  readonly key: string;
  readonly questionId: string;
  readonly groupId: string;
  readonly questionText: string;
  readonly fileName: string;
  readonly reason: string | null;
}

interface ReportDownloadDialogProps {
  isDraft: boolean;
  reasons: readonly DraftReason[];
  onJump: (target: DraftJumpTarget) => void;
  rejectedEvidence?: readonly RejectedEvidenceItem[];
  onJumpToEvidence?: (item: RejectedEvidenceItem) => void;
  exportingFormat: ReportFormat | null;
  error: string | null;
  themeLabel?: string | null;
  onLinkEmail?: () => Promise<void>;
  onDownload: (format: ReportFormat) => void;
  onClose: () => void;
}

export function ReportDownloadDialog({
  isDraft,
  reasons,
  onJump,
  rejectedEvidence = [],
  onJumpToEvidence,
  exportingFormat,
  error,
  themeLabel = null,
  onLinkEmail,
  onDownload,
  onClose,
}: ReportDownloadDialogProps) {
  const t = useT();
  const busy = exportingFormat !== null;
  return (
    <Modal title={t("Tải báo cáo")} onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted">
            {t("Bạn có thể tải cả hai định dạng.")}
          </p>
          {themeLabel ? (
            <p className="mt-1 text-xs text-subtle">{themeLabel}</p>
          ) : null}
        </div>
        {isDraft ? (
          <span className="rounded-full bg-warning-50 px-3 py-1 text-xs font-medium text-warning-600">
            {t("Bản nháp")}
          </span>
        ) : null}
      </div>

      <div className="mt-5 space-y-5">
        <div>
          <Button
            className="w-full"
            disabled={busy}
            onClick={() => onDownload("pdf")}
            leadingIcon={
              exportingFormat === "pdf" ? (
                <LoaderCircle aria-hidden className="size-4 animate-spin" />
              ) : (
                <FileDown aria-hidden className="size-4" />
              )
            }
          >
            {exportingFormat === "pdf"
              ? t("Đang tạo PDF...")
              : t("Tải xuống PDF")}
          </Button>
          <p className="mt-1.5 text-xs text-muted">
            {t("Giữ nguyên bố cục, phù hợp để in và chia sẻ.")}
          </p>
        </div>
        <div>
          <Button
            variant="secondary"
            className="w-full"
            disabled={busy}
            onClick={() => onDownload("docx")}
            leadingIcon={
              exportingFormat === "docx" ? (
                <LoaderCircle aria-hidden className="size-4 animate-spin" />
              ) : (
                <FileText aria-hidden className="size-4" />
              )
            }
          >
            {exportingFormat === "docx"
              ? t("Đang tạo Word...")
              : t("Tải xuống Word")}
          </Button>
          <p className="mt-1.5 text-xs text-muted">
            {t(
              "Định dạng .docx để tiếp tục chỉnh sửa. Nội dung giống bản PDF, nhưng cách trình bày đơn giản hơn (một cột, mục lục không có số trang) và có thể lệch nhẹ tùy phần mềm mở file. Cần gửi đúng bố cục thì dùng PDF.",
            )}
          </p>
        </div>
      </div>

      {rejectedEvidence.length > 0 ? (
        <details className="group mt-5 rounded-card border border-border bg-surface-muted">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium">
            <span>
              {t("Minh chứng tải lên chưa hợp lệ ({count})", { count: rejectedEvidence.length })}
            </span>
            <ChevronDown
              aria-hidden
              className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="border-t border-border px-4 py-3">
            <ul className="space-y-3">
              {rejectedEvidence.map((item) => (
                <li key={item.key} className="text-sm">
                  <p className="line-clamp-2 font-medium">{item.questionText}</p>
                  <p className="mt-0.5 break-all text-xs text-muted">{item.fileName}</p>
                  {item.reason ? <p className="mt-0.5 text-xs text-danger-600">{item.reason}</p> : null}
                  {onJumpToEvidence ? (
                    <button
                      type="button"
                      onClick={() => onJumpToEvidence(item)}
                      className="mt-1 text-xs font-medium text-primary-700 underline underline-offset-2 hover:text-primary-900"
                    >
                      {t("Đi đến câu hỏi")}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">
              {t("Sau khi sửa, hãy bấm Tạo báo cáo lại.")}
            </p>
          </div>
        </details>
      ) : null}

      {isDraft ? (
        <div
          role="note"
          className="mt-5 flex gap-3 rounded-card border border-warning-600/40 bg-warning-50 px-4 py-3 text-sm"
        >
          <Info
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-warning-600"
          />
          <div>
            <p className="font-medium">
              {t("Báo cáo này sẽ mang chữ “Bản nháp”")}
            </p>
            <p className="mt-0.5 text-muted">
              {t(
                "Bạn vẫn tải được. Chữ “Bản nháp” sẽ biến mất khi bạn xử lý xong:",
              )}
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted">
              {reasons.map((reason) => (
                <li key={reason.text}>
                  {reason.text}{" "}
                  <button
                    type="button"
                    onClick={() => onJump(reason.target)}
                    className="font-medium text-primary-700 underline underline-offset-2 hover:text-primary-900"
                  >
                    {t("Đi đến câu hỏi")}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <div className="mt-5">
        <EmailOtpForm idPrefix="report-dialog" onVerified={onLinkEmail} />
      </div>

      {error ? (
        <p role="alert" className="mt-4 text-xs text-danger-600">
          {error}
        </p>
      ) : null}

      <div className="mt-5 border-t border-border pt-4">
        <Button
          variant="secondary"
          className="w-full"
          disabled={busy}
          onClick={onClose}
        >
          {t("Quay lại chỉnh sửa")}
        </Button>
        <p className="mt-3 text-xs text-muted">
          {t("Hồ sơ do doanh nghiệp tự khai, chưa được tổ chức bên ngoài kiểm chứng.")}
        </p>
      </div>
    </Modal>
  );
}
