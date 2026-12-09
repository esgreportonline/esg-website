import { BANK_REVIEW_LABELS } from "@esg/shared/node";
import ExcelJS from "exceljs";

import {
  BANK_TABS,
  BASIC_LABEL,
  EXTENDED_LABEL,
  OPTIONAL_LABEL,
  REQUIRED_LABEL,
} from "./question-bank.constants.js";
import type { ParsedBank, ParsedQuestion } from "./question-bank.types.js";
import {
  columnsFor,
  GUIDE_TAB_NAME,
  inputTypeLabel,
  inputTypesFor,
  LISTS_TAB_NAME,
  PILLAR_CHOICES,
  REQUIRED_CHOICES,
  REVIEW_CHOICES,
  SIMPLE_COLUMNS,
  SOURCE_VERSION_LABEL,
  TIER_CHOICES,
  type ChoiceList,
  type SimpleColumnKey,
} from "./simple-format.js";
import { addColumnValidation } from "./xlsx-validation.js";

const SPARE_ROWS = 200;
const HEADER_FILL = "FF14532D";
const REQUIRED_FILL = "FF9A3412";
const SOFT_FILL = "FFF0FDF4";

const LIST_TITLES: Readonly<Record<ChoiceList, string>> = {
  pillar: "Trụ cột",
  surveyType: "Loại trả lời",
  profileType: "Loại trả lời (tab Hồ sơ)",
  required: "Bắt buộc",
  tier: "Mức khai báo",
  review: "Trạng thái duyệt",
};

const LISTS: ReadonlyArray<readonly [ChoiceList, readonly string[]]> = [
  ["pillar", Object.values(PILLAR_CHOICES)],
  ["surveyType", inputTypesFor("core").map(inputTypeLabel)],
  ["profileType", inputTypesFor("profile").map(inputTypeLabel)],
  ["required", REQUIRED_CHOICES],
  ["tier", TIER_CHOICES],
  ["review", REVIEW_CHOICES],
];

const MUST_FILL: ReadonlySet<SimpleColumnKey> = new Set(["pillar", "text"]);

const STEPS: readonly string[] = [
  "Mỗi tab từ 01 đến 10 là một nhóm câu hỏi. Mỗi dòng là một câu.",
  "Sửa câu: sửa ngay trên dòng đó, giữ nguyên Mã câu.",
  "Thêm câu: viết vào một dòng mới ở đúng tab và để trống Mã câu.",
  "Xóa câu: xóa cả dòng. Muốn ẩn tạm thì đổi Trạng thái duyệt, không cần xóa.",
  "Đổi thứ tự: di chuyển cả dòng. Thứ tự dòng là thứ tự câu hỏi.",
  "Không đổi tên tab, không đổi tên hoặc xóa cột.",
  "Lưu file dạng .xlsx. Ở trang quản trị bấm Nhập từ Excel, chọn file, bấm Kiểm tra file rồi Nhập thành bản nháp (hoặc Thay bản nháp).",
  "Khảo sát chỉ thay đổi sau khi bạn xuất bản bản nháp.",
  "Sau khi nhập, muốn sửa tiếp bằng Excel thì tải file mới về để có mã của các câu vừa thêm.",
];

const COLOR_NOTES: ReadonlyArray<readonly [string, string | null, string]> = [
  [
    "Nền đỏ gạch",
    REQUIRED_FILL,
    "Bắt buộc điền ở mọi dòng có câu hỏi: cột Trụ cột và cột Câu hỏi (tab 01 Hồ sơ chỉ có cột Câu hỏi).",
  ],
  [
    "Nền xanh đậm",
    HEADER_FILL,
    "Được để trống (xem cột Nếu để trống bên dưới). Riêng Mã câu chỉ để trống ở câu mới, câu đã có thì giữ nguyên.",
  ],
  [
    "Lưu ý",
    null,
    "Cột tên Bắt buộc hỏi doanh nghiệp có phải trả lời câu đó không. Cột này để trống được, khi đó hiểu là Có.",
  ],
];

const EXAMPLE: Readonly<Partial<Record<SimpleColumnKey, string>>> = {
  code: "(để trống)",
  pillar: PILLAR_CHOICES.E,
  topic: "Nước",
  text: "Doanh nghiệp có theo dõi lượng nước sử dụng hằng tháng không?",
  guidance: "Chọn Một phần nếu chỉ theo dõi ở một số cơ sở.",
  evidenceHint: "Hóa đơn nước, sổ theo dõi",
  improvementHint: "Lập bảng theo dõi lượng nước hằng tháng.",
  inputType: inputTypeLabel("PRACTICE"),
  unit: "(để trống)",
  required: REQUIRED_LABEL,
  declarationLevel: BASIC_LABEL,
  reviewStatus: BANK_REVIEW_LABELS.pending,
};

function columnLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

function listRange(list: ChoiceList): string {
  const index = LISTS.findIndex(([name]) => name === list);
  const letter = columnLetter(index);
  const size = LISTS[index]?.[1].length ?? 0;
  return `'${LISTS_TAB_NAME}'!$${letter}$2:$${letter}$${size + 1}`;
}

function paintHeader(cell: ExcelJS.Cell, color: string): void {
  cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
  cell.alignment = { wrapText: true, vertical: "middle" };
}

function valueOf(question: ParsedQuestion, key: SimpleColumnKey): string {
  if (key === "pillar") {
    return question.pillar === null ? "" : PILLAR_CHOICES[question.pillar];
  }
  if (key === "inputType") {
    return inputTypeLabel(question.inputType);
  }
  if (key === "required") {
    return question.required ? REQUIRED_LABEL : OPTIONAL_LABEL;
  }
  if (key === "declarationLevel") {
    return question.declarationLevel === "extended" ? EXTENDED_LABEL : BASIC_LABEL;
  }
  if (key === "reviewStatus") {
    return BANK_REVIEW_LABELS[question.reviewStatus];
  }
  return question[key] ?? "";
}

function addGuide(workbook: ExcelJS.Workbook, version: string | null): void {
  const sheet = workbook.addWorksheet(GUIDE_TAB_NAME);
  sheet.columns = [36, 62, 26, 30, 46].map((width) => ({
    width,
    style: { alignment: { wrapText: true, vertical: "top" } },
  }));
  const title = (text: string): void => {
    sheet.addRow([]);
    const row = sheet.addRow([text]);
    row.font = { bold: true, size: 13 };
  };

  const heading = sheet.addRow(["Hướng dẫn điền bộ câu hỏi ESG"]);
  heading.font = { bold: true, size: 16 };
  sheet.mergeCells(heading.number, 1, heading.number, 5);
  const source = sheet.addRow([SOURCE_VERSION_LABEL, version ?? ""]);
  source.getCell(1).font = { italic: true };
  source.getCell(2).numFmt = "@";

  title("Cách làm");
  STEPS.forEach((step, index) => {
    const row = sheet.addRow([`Bước ${index + 1}`, step]);
    sheet.mergeCells(row.number, 2, row.number, 5);
  });

  title("Màu tiêu đề cột");
  for (const [label, color, meaning] of COLOR_NOTES) {
    const row = sheet.addRow([label, meaning]);
    row.height = 32;
    if (color === null) {
      row.getCell(1).font = { bold: true };
    } else {
      paintHeader(row.getCell(1), color);
    }
    sheet.mergeCells(row.number, 2, row.number, 5);
    for (const column of [1, 2]) {
      row.getCell(column).alignment = { wrapText: true, vertical: "middle" };
    }
  }

  title("Ý nghĩa các cột");
  const header = sheet.addRow(["Cột", "Ý nghĩa", "Nếu để trống", "Giá trị được chọn", "Ví dụ"]);
  header.eachCell((cell) => paintHeader(cell, HEADER_FILL));
  for (const item of SIMPLE_COLUMNS) {
    const values = LISTS.find(([name]) => name === item.list)?.[1] ?? [];
    const choices =
      item.key === "inputType" ? "Xem danh sách bên dưới" : values.join("\n");
    const row = sheet.addRow([item.header, item.meaning, item.whenEmpty, choices, EXAMPLE[item.key] ?? ""]);
    row.getCell(1).font = { bold: true };
    row.getCell(5).fill = { type: "pattern", pattern: "solid", fgColor: { argb: SOFT_FILL } };
  }

  title("Danh sách Loại trả lời");
  const typeHeader = sheet.addRow(["Loại trả lời", "Dùng ở"]);
  typeHeader.eachCell((cell) => paintHeader(cell, HEADER_FILL));
  const survey = new Set(inputTypesFor("core"));
  for (const type of inputTypesFor("profile")) {
    sheet.addRow([inputTypeLabel(type), survey.has(type) ? "Mọi tab" : "Chỉ tab Hồ sơ"]);
  }
}

function addContent(workbook: ExcelJS.Workbook, bank: ParsedBank | null): void {
  for (const tab of BANK_TABS) {
    const columns = columnsFor(tab.track);
    const sheet = workbook.addWorksheet(tab.tabName, {
      views: [{ state: "frozen", ySplit: 1, xSplit: 1 }],
    });
    sheet.columns = columns.map((item) => ({
      header: item.header,
      width: item.width,
      style: { numFmt: "@", alignment: { wrapText: true, vertical: "top" } },
    }));
    columns.forEach((item, index) => {
      paintHeader(sheet.getCell(1, index + 1), MUST_FILL.has(item.key) ? REQUIRED_FILL : HEADER_FILL);
    });
    const own = (bank?.questions ?? [])
      .filter((question) => question.source === tab.source)
      .sort((a, b) => a.position - b.position);
    for (const question of own) {
      sheet.addRow(columns.map((item) => valueOf(question, item.key)));
    }
    columns.forEach((item, index) => {
      if (item.list === null) {
        return;
      }
      const list: ChoiceList =
        item.key === "inputType" && tab.track === "profile" ? "profileType" : item.list;
      addColumnValidation(sheet, index + 1, own.length + 1 + SPARE_ROWS, {
        type: "list",
        allowBlank: true,
        formulae: [listRange(list)],
        showErrorMessage: true,
        errorTitle: item.header,
        error: "Hãy chọn một giá trị trong danh sách.",
      });
    });
  }
}

function addLists(workbook: ExcelJS.Workbook): void {
  const sheet = workbook.addWorksheet(LISTS_TAB_NAME, { state: "hidden" });
  LISTS.forEach(([name, values], index) => {
    sheet.getCell(1, index + 1).value = LIST_TITLES[name];
    values.forEach((value, offset) => {
      sheet.getCell(offset + 2, index + 1).value = value;
    });
    sheet.getColumn(index + 1).width = 36;
  });
}

export async function writeSimpleWorkbook(bank: ParsedBank | null): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  addGuide(workbook, bank?.version ?? null);
  addContent(workbook, bank);
  addLists(workbook);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
