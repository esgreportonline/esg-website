import ExcelJS from "exceljs";

import type { Reject } from "./migrate-sheet.js";

export async function writeRejectsFile(path: string, rejects: readonly Reject[]): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Dòng bị bỏ qua");
  sheet.columns = [
    { header: "Tab", key: "tab", width: 28 },
    { header: "Dòng", key: "row", width: 8 },
    { header: "Mã", key: "key", width: 26 },
    { header: "Lý do", key: "reason", width: 90 },
  ];
  sheet.getRow(1).font = { bold: true };
  for (const item of rejects) {
    sheet.addRow({ tab: item.tab, row: item.row, key: item.key, reason: item.reason });
  }
  await workbook.xlsx.writeFile(path);
}
