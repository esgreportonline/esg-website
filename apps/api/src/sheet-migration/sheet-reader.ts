import ExcelJS from "exceljs";

export interface SheetRow {
  readonly rowNumber: number;
  readonly cells: Readonly<Record<string, string>>;
}

export interface SheetTable {
  readonly name: string;
  readonly headers: readonly string[];
  readonly rows: readonly SheetRow[];
}

const HEADER_SCAN_ROWS = 30;

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value.trim();
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if ("richText" in value) {
    return value.richText
      .map((part) => part.text)
      .join("")
      .trim();
  }
  if ("result" in value) {
    return value.result === undefined || value.result instanceof Error
      ? ""
      : cellText(value.result as ExcelJS.CellValue);
  }
  if ("text" in value) {
    return cellText(value.text as ExcelJS.CellValue);
  }
  return "";
}

function findHeaderRow(sheet: ExcelJS.Worksheet, keyColumn: string): number {
  const limit = Math.min(sheet.rowCount, HEADER_SCAN_ROWS);
  for (let index = 1; index <= limit; index += 1) {
    const row = sheet.getRow(index);
    for (let column = 1; column <= sheet.columnCount; column += 1) {
      if (cellText(row.getCell(column).value).normalize("NFC") === keyColumn) {
        return index;
      }
    }
  }
  return 0;
}

export function readTable(sheet: ExcelJS.Worksheet, keyColumn: string): SheetTable | null {
  const headerRowNumber = findHeaderRow(sheet, keyColumn);
  if (headerRowNumber === 0) {
    return null;
  }
  const headerRow = sheet.getRow(headerRowNumber);
  const headers: string[] = [];
  for (let column = 1; column <= sheet.columnCount; column += 1) {
    headers.push(cellText(headerRow.getCell(column).value).normalize("NFC"));
  }

  const rows: SheetRow[] = [];
  for (let index = headerRowNumber + 1; index <= sheet.rowCount; index += 1) {
    const row = sheet.getRow(index);
    const cells: Record<string, string> = {};
    let hasValue = false;
    headers.forEach((header, offset) => {
      if (header === "") {
        return;
      }
      const text = cellText(row.getCell(offset + 1).value).normalize("NFC");
      if (text !== "") {
        hasValue = true;
      }
      if (!(header in cells)) {
        cells[header] = text;
      }
    });
    if (hasValue) {
      rows.push({ rowNumber: index, cells });
    }
  }
  return { name: sheet.name, headers, rows };
}

export interface TabRequest {
  readonly tab: string;
  readonly keyColumn: string;
}

export interface WorkbookRead {
  readonly tables: ReadonlyMap<string, SheetTable>;
  readonly missingTabs: readonly string[];
  readonly missingKeys: readonly string[];
}

export async function readWorkbook(
  path: string,
  requests: readonly TabRequest[],
): Promise<WorkbookRead> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(path);
  const tables = new Map<string, SheetTable>();
  const missingTabs: string[] = [];
  const missingKeys: string[] = [];
  for (const request of requests) {
    const sheet = workbook.getWorksheet(request.tab);
    if (sheet === undefined) {
      missingTabs.push(request.tab);
      continue;
    }
    const table = readTable(sheet, request.keyColumn);
    if (table === null) {
      missingKeys.push(request.tab);
      continue;
    }
    tables.set(request.tab, table);
  }
  return { tables, missingTabs, missingKeys };
}
