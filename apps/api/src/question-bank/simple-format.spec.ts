import { inflateRawSync } from "node:zlib";

import ExcelJS from "exceljs";
import { beforeAll, describe, expect, it } from "vitest";

import { assembleSimpleBank } from "./assemble-simple-bank.js";
import { writeBankWorkbook } from "./bank-export.js";
import { detectFormat, readImportFile } from "./bank-file-import.js";
import { checkQuestionBank } from "./import-question-bank.js";
import { readSimpleSheet } from "./parse-simple-bank.js";
import { QUESTION_BANK_XLSX } from "./question-bank-fixture.js";
import type { ParsedBank, ParsedQuestion } from "./question-bank.types.js";
import { SIMPLE_CONTENT_TABS } from "./simple-format.js";
import { writeSimpleWorkbook } from "./simple-export.js";
import { hasErrors, validateQuestionBank } from "./validate-question-bank.js";

let source: ParsedBank;
let exported: Buffer;
let template: Buffer;

beforeAll(async () => {
  source = (await checkQuestionBank(QUESTION_BANK_XLSX)).bank;
  exported = await writeSimpleWorkbook(source);
  template = await writeSimpleWorkbook(null);
});

async function open(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  return workbook;
}

async function save(workbook: ExcelJS.Workbook): Promise<Buffer> {
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function sheetOf(workbook: ExcelJS.Workbook, name: string): ExcelJS.Worksheet {
  const sheet = workbook.getWorksheet(name);
  if (sheet === undefined) {
    throw new Error(`Thiếu tab ${name}`);
  }
  return sheet;
}

function columnOf(sheet: ExcelJS.Worksheet, header: string): number {
  for (let column = 1; column <= sheet.columnCount; column += 1) {
    if (sheet.getCell(1, column).value === header) {
      return column;
    }
  }
  throw new Error(`Thiếu cột ${header}`);
}

function write(sheet: ExcelJS.Worksheet, row: number, values: Record<string, string>): void {
  for (const [header, value] of Object.entries(values)) {
    sheet.getCell(row, columnOf(sheet, header)).value = value;
  }
}

async function assemble(buffer: Buffer, known: readonly ParsedQuestion[] = source.questions) {
  const sheet = readSimpleSheet(await readImportFile(buffer));
  return assembleSimpleBank(sheet, { version: "0.2", known, reviewer: "Người nhập", today: "2026-11-28" });
}

function errorsOf(bank: ParsedBank): string[] {
  return validateQuestionBank(bank, { requireApproved: false })
    .filter((issue) => issue.severity === "error")
    .map((issue) => `${issue.tab}|${issue.row ?? ""}|${issue.message}`);
}

function find(bank: ParsedBank, code: string): ParsedQuestion {
  const question = bank.questions.find((item) => item.code === code);
  if (question === undefined) {
    throw new Error(`Thiếu câu ${code}`);
  }
  return question;
}

function comparable(question: ParsedQuestion) {
  return { ...question, tabName: "", sourceRow: 0 };
}

function worksheetXml(file: Buffer): string[] {
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let offset = file.readUInt32LE(end + 16);
  const sheets: string[] = [];
  for (let index = 0; index < file.readUInt16LE(end + 10); index += 1) {
    const method = file.readUInt16LE(offset + 10);
    const size = file.readUInt32LE(offset + 20);
    const nameLength = file.readUInt16LE(offset + 28);
    const local = file.readUInt32LE(offset + 42);
    const name = file.toString("utf8", offset + 46, offset + 46 + nameLength);
    if (name.startsWith("xl/worksheets/sheet")) {
      const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
      const body = file.subarray(start, start + size);
      sheets.push((method === 8 ? inflateRawSync(body) : body).toString("utf8"));
    }
    offset += 46 + nameLength + file.readUInt16LE(offset + 30) + file.readUInt16LE(offset + 32);
  }
  return sheets;
}

describe("file mẫu đơn giản", () => {
  it("mỗi cột chỉ có một vùng danh sách chọn, không chồng nhau", async () => {
    for (const file of [template, exported, await writeBankWorkbook(source)]) {
      const ranges = worksheetXml(file).map((xml) =>
        [...xml.matchAll(/<dataValidation [^>]*sqref="([^"]+)"/g)].map((match) => match[1] ?? ""),
      );

      expect(ranges.flat().length).toBeGreaterThan(0);
      for (const list of ranges) {
        expect(list.every((range) => /^([A-Z]+)2:\1\d+$/.test(range))).toBe(true);
        expect(new Set(list.map((range) => range.split("2:")[0])).size).toBe(list.length);
      }
    }
  });

  it("mẫu trống có tab hướng dẫn, 10 tab câu hỏi và danh mục ẩn", async () => {
    const workbook = await open(template);

    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Hướng dẫn",
      ...SIMPLE_CONTENT_TABS,
      "Danh mục",
    ]);
    expect(sheetOf(workbook, "Danh mục").state).toBe("hidden");
    const common = sheetOf(workbook, "02 Chung");
    const type = common.getCell(2, columnOf(common, "Loại trả lời")).dataValidation;
    expect(type.formulae?.[0]).toMatch(/^'Danh mục'!\$B\$2:\$B\$\d+$/);

    const sheet = readSimpleSheet(await readImportFile(template));
    expect(sheet).toMatchObject({ sourceVersion: null, rows: [], issues: [] });
    expect(errorsOf(await assemble(template, []))).toEqual(["||Không có câu hỏi hợp lệ nào để nhập."]);
  });

  it("tab hướng dẫn giải thích hai màu tiêu đề đúng với màu ở các tab câu hỏi", async () => {
    const workbook = await open(template);
    const guide = sheetOf(workbook, "Hướng dẫn");
    const colorOf = (cell: ExcelJS.Cell): string | undefined =>
      cell.fill?.type === "pattern" ? cell.fill.fgColor?.argb : undefined;
    const noteColor = (label: string): string | undefined => {
      for (let row = 1; row <= guide.rowCount; row += 1) {
        if (guide.getCell(row, 1).value === label) {
          return colorOf(guide.getCell(row, 1));
        }
      }
      throw new Error(`Thiếu dòng ${label}`);
    };
    const must = noteColor("Nền đỏ gạch");
    const optional = noteColor("Nền xanh đậm");

    expect(must).toBeDefined();
    expect(optional).toBeDefined();
    expect(must).not.toBe(optional);
    for (const name of SIMPLE_CONTENT_TABS) {
      const sheet = sheetOf(workbook, name);
      for (let column = 1; column <= sheet.columnCount; column += 1) {
        const cell = sheet.getCell(1, column);
        const required = cell.value === "Trụ cột" || cell.value === "Câu hỏi";
        expect(colorOf(cell)).toBe(required ? must : optional);
      }
    }
  });

  it("nhận ra định dạng mới, định dạng kỹ thuật và file lạ", async () => {
    expect(detectFormat(await readImportFile(exported))).toBe("simple");
    expect(detectFormat(await readImportFile(template))).toBe("simple");
    expect(detectFormat(await readImportFile(await writeBankWorkbook(source)))).toBe("technical");

    const other = new ExcelJS.Workbook();
    other.addWorksheet("Sheet1").addRow(["Họ tên"]);
    expect(detectFormat(await readImportFile(await save(other)))).toBeNull();
  });

  it("tải xuống rồi nhập lại giữ nguyên mọi trường, kể cả dữ liệu không có trong file", async () => {
    const bank = await assemble(exported);

    expect(errorsOf(bank)).toEqual([]);
    expect(readSimpleSheet(await readImportFile(exported)).sourceVersion).toBe(source.version);
    const byCode = (list: readonly ParsedQuestion[]) =>
      [...list].sort((a, b) => a.code.localeCompare(b.code)).map(comparable);
    expect(byCode(bank.questions)).toEqual(byCode(source.questions));
    expect(bank.groups.map((group) => group.code)).toEqual(source.groups.map((group) => group.code));
  });

  it("câu mới để trống mã được cấp mã, xếp nhóm theo chủ đề và nhập lại không đổi mã", async () => {
    const workbook = await open(template);
    const sheet = sheetOf(workbook, "02 Chung");
    for (let index = 0; index < 8; index += 1) {
      write(sheet, index + 2, {
        "Trụ cột": "E · Môi trường",
        "Chủ đề": index < 6 ? "Năng lượng" : "Nước",
        "Câu hỏi": `Câu số ${index + 1}`,
        "Trạng thái duyệt": index === 0 ? "Đã duyệt" : "",
      });
    }
    const file = await save(workbook);
    const first = await assemble(file, []);

    expect(errorsOf(first)).toEqual([]);
    expect(first.questions.map((question) => question.code)).toEqual(
      Array.from({ length: 8 }, (_, index) => `C-00${index + 1}`),
    );
    expect(first.groups.map((group) => group.title)).toEqual(["Năng lượng", "Năng lượng", "Nước"]);
    expect(find(first, "C-002")).toMatchObject({
      inputType: "PRACTICE",
      required: true,
      declarationLevel: "basic",
      reviewStatus: "pending",
      evidenceRule: { code: "EV-PRACTICE" },
      route: {},
      rolloutStatus: "not_started",
    });

    const again = await assemble(file, first.questions);
    expect(again.questions.map(comparable)).toEqual(first.questions.map(comparable));
    expect(find(again, "C-001")).toMatchObject({ reviewedBy: "Người nhập", reviewedOn: "2026-11-28" });
  });

  it("thêm câu giữa file đang dùng: cấp mã tiếp theo và kế thừa điều kiện của ngành", async () => {
    const workbook = await open(exported);
    const sheet = sheetOf(workbook, "03 Sản xuất");
    sheet.insertRow(3, []);
    write(sheet, 3, { "Trụ cột": "s", "Câu hỏi": "Câu thêm giữa tab", "Trạng thái duyệt": "đã duyệt" });
    const bank = await assemble(await save(workbook));

    expect(errorsOf(bank)).toEqual([]);
    expect(find(bank, "MAN-013")).toMatchObject({
      position: 2,
      pillar: "S",
      route: { sector_any: ["MAN"], capability_any: ["machinery", "chemicals"] },
      reviewedBy: "Người nhập",
      reviewedOn: "2026-11-28",
    });
    const sizes = new Map<string, number>();
    for (const question of bank.questions) {
      sizes.set(question.saveGroup, (sizes.get(question.saveGroup) ?? 0) + 1);
    }
    expect(Math.max(...sizes.values())).toBeLessThanOrEqual(5);
  });

  it("đổi loại trả lời thì quy tắc minh chứng đổi theo, nội dung chi tiết vẫn giữ", async () => {
    const workbook = await open(exported);
    const sheet = sheetOf(workbook, "02 Chung");
    write(sheet, 2, { "Loại trả lời": "Số liệu" });
    const bank = await assemble(await save(workbook));
    const changed = find(bank, "C-001");
    const original = find(source, "C-001");

    expect(original.inputType).toBe("PRACTICE");
    expect(changed.evidenceRule).toEqual({ ...original.evidenceRule, code: "EV-DATA" });
  });

  it("chỉ ra tab, dòng và cách sửa khi file sai", async () => {
    const workbook = await open(exported);
    const common = sheetOf(workbook, "02 Chung");
    write(common, 3, { "Mã câu": "C-001" });
    write(common, 4, { "Trụ cột": "" });
    write(common, 5, { "Loại trả lời": "Chọn nhiều" });
    write(common, 6, { "Loại trả lời": "Đồng ý tự nguyện" });
    write(common, 7, { "Bắt buộc": "Có lẽ", "Mã câu": "MAN-001" });
    write(common, 8, { "Câu hỏi": "" });
    const messages = errorsOf(await assemble(await save(workbook))).join("\n");

    expect(messages).toContain("02 Chung|3|Mã câu bị lặp");
    expect(messages).toContain("02 Chung|4|Chưa chọn Trụ cột");
    expect(messages).toContain("02 Chung|5|Không có Loại trả lời");
    expect(messages).toContain("chỉ dùng ở tab Hồ sơ");
    expect(messages).toContain("02 Chung|7|Mã câu ở tab này phải có dạng C-001");
    expect(messages).toContain('Cột "Bắt buộc" đang là "Có lẽ"');
    expect(messages).toContain("02 Chung|8|Thiếu nội dung");
  });

  it("báo thiếu tab, thiếu cột và nhận chữ tiếng Việt dạng tổ hợp", async () => {
    const workbook = await open(exported);
    workbook.removeWorksheet(sheetOf(workbook, "05 Dịch vụ").id);
    const common = sheetOf(workbook, "02 Chung");
    common.getCell(1, columnOf(common, "Góp ý")).value = "Ghi chú";
    const broken = errorsOf(await assemble(await save(workbook))).join("\n");
    expect(broken).toContain("05 Dịch vụ||Thiếu tab này");
    expect(broken).toContain('02 Chung||Thiếu cột "Góp ý"');

    const decomposed = await open(exported);
    const sheet = sheetOf(decomposed, "02 Chung");
    const column = columnOf(sheet, "Trạng thái duyệt");
    sheet.getCell(1, column).value = "Trạng thái duyệt".normalize("NFD");
    sheet.getCell(2, column).value = "Loại bỏ".normalize("NFD");
    const bank = await assemble(await save(decomposed));
    expect(hasErrors(bank.issues)).toBe(false);
    expect(find(bank, "C-001").reviewStatus).toBe("rejected");
  });
});
