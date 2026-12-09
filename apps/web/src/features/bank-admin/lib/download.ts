import type { BankSummary } from "@esg/shared";

import { downloadFile } from "@/features/backoffice/lib/api";

export function downloadBank(
  bank: Pick<BankSummary, "id" | "version">,
): Promise<void> {
  return downloadFile(
    `/admin/question-banks/${bank.id}/export`,
    `bo-cau-hoi-${bank.version}.xlsx`,
  );
}

export function downloadTechnicalBank(
  bank: Pick<BankSummary, "id" | "version">,
): Promise<void> {
  return downloadFile(
    `/admin/question-banks/${bank.id}/export?format=technical`,
    `bo-cau-hoi-${bank.version}-ky-thuat.xlsx`,
  );
}

export function downloadTemplate(): Promise<void> {
  return downloadFile(
    "/admin/question-banks/template",
    "mau-bo-cau-hoi.xlsx",
  );
}
