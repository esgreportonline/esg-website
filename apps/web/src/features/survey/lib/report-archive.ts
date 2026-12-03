import { REPORT_ARCHIVE_LIMITS } from "@esg/shared";
import type { ReportArchiveLocale, ReportSnapshot } from "@esg/shared";

import { ApiError } from "@/lib/api-client";

import { postReportExport } from "../services/report-archive.service";
import type { ReportExportResult } from "../services/report-archive.service";

export interface ArchiveFile {
  readonly name: string;
  readonly blob: Blob;
}

export interface ArchiveInput {
  readonly reportCode: string;
  readonly claimToken: string | null;
  readonly pdf: ArchiveFile;
  readonly docx: ArchiveFile;
  readonly locale: ReportArchiveLocale;
  readonly isDraft: boolean;
  readonly isBrandTheme: boolean;
  readonly snapshot: ReportSnapshot;
}

function assertFileSize(file: ArchiveFile): void {
  if (file.blob.size === 0 || file.blob.size > REPORT_ARCHIVE_LIMITS.maxFileBytes) {
    throw new ApiError({
      status: 0,
      code: "file_too_large",
      message: "Kích thước file báo cáo không hợp lệ.",
    });
  }
}

export async function archiveReport(input: ArchiveInput): Promise<ReportExportResult> {
  assertFileSize(input.pdf);
  assertFileSize(input.docx);
  return postReportExport({
    reportCode: input.reportCode,
    claimToken: input.claimToken,
    locale: input.locale,
    status: input.isDraft ? "draft" : "complete",
    theme: input.isBrandTheme ? "brand" : "default",
    snapshot: JSON.stringify(input.snapshot),
    pdf: input.pdf,
    docx: input.docx,
  });
}
