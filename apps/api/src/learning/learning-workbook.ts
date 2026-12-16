import ExcelJS from "exceljs";

import type { LearningConfig, PracticeTask } from "../database/schema/index.js";
import {
  ASSETS_TAB,
  CONFIG_TAB,
  DOMAIN_HEADER,
  INDUSTRY_LABELS,
  LEARNING_LEVELS,
  LEVEL_NAMES,
  LEVEL_TABS,
  OVERVIEW_TAB,
  PRACTICE_TAB,
  RUBRIC_TAB,
} from "./learning.constants.js";
import type { ParsedAsset, ParsedQuestion } from "./learning.types.js";

export const GUIDE_TAB = "HUONG_DAN";

export interface WorkbookData {
  contentVersion: string | null;
  config: LearningConfig;
  assets: readonly ParsedAsset[];
  questions: readonly ParsedQuestion[];
}

const HEADER_ROW = 6;
const FIRST_DATA_ROW = 7;
const VALIDATION_ROWS = 400;
const HEADER_FILL = "FF1F5C3A";
const HEADER_FONT = "FFFFFFFF";

const LEVEL_TITLES: Readonly<Record<number, string>> = {
  1: "Nền tảng",
  2: "Thực hành",
  3: "Điều phối",
  4: "Chuyên ngành",
  5: "Chuyên gia và đào tạo",
};

const APPROVAL_TEXT = ["Chờ duyệt", "Cần sửa", "Đã duyệt", "Từ chối"] as const;
const APPROVAL_BY_VALUE: Readonly<Record<string, string>> = {
  pending: "Chờ duyệt",
  changes: "Cần sửa",
  approved: "Đã duyệt",
  rejected: "Từ chối",
};
const INDUSTRY_TEXT = ["Chung", "Sản xuất", "Giáo dục", "Thực phẩm", "Lưu trú"] as const;
const INDUSTRY_BY_VALUE: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(INDUSTRY_LABELS).map(([label, value]) => [value, label.replace(/^./u, (first) => first.toUpperCase())]),
);
const DOMAIN_TEXT = ["ENVIRONMENT", "SOCIAL", "GOVERNANCE", "DATA_EVIDENCE", "REPORTING_ACTION"] as const;
const KIND_TEXT = ["Một đáp án", "Nhiều đáp án", "Hình ảnh", "Video"] as const;
const CLUSTER_TEXT = ["ESG", "Nền tảng"] as const;
const YES_NO = ["Có", "Không"] as const;
const LETTERS = ["A", "B", "C", "D"] as const;

const DEFAULT_MATRIX: Readonly<Record<string, { total: number; esg: number; platform: number; minutes: number; note: string }>> = {
  "1": { total: 20, esg: 16, platform: 4, minutes: 30, note: "Không yêu cầu dự án" },
  "2": { total: 25, esg: 20, platform: 5, minutes: 40, note: "Bài thực hành đạt từ 80/100" },
  "3": { total: 25, esg: 20, platform: 5, minutes: 45, note: "Bài thực hành đạt từ 80/100" },
  "4": { total: 15, esg: 12, platform: 3, minutes: 40, note: "8 câu ESG chung + 4 câu đúng ngành; bài thực hành đạt từ 80/100" },
  "5": { total: 20, esg: 16, platform: 4, minutes: 45, note: "Bài thực hành đạt từ 80/100" },
};

interface Column {
  header: string;
  width: number;
  list?: readonly string[];
}

function sheetWithFrame(workbook: ExcelJS.Workbook, name: string, title: string, note: string): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: "frozen", xSplit: 2, ySplit: HEADER_ROW, showGridLines: false }],
  });
  sheet.getColumn(1).width = 3;
  sheet.getCell("B2").value = title;
  sheet.getCell("B2").font = { bold: true, size: 16, color: { argb: HEADER_FILL } };
  sheet.getCell("B3").value = name;
  sheet.getCell("B3").font = { color: { argb: "FF6B7280" }, size: 10 };
  sheet.getCell("B5").value = note;
  sheet.getCell("B5").font = { italic: true, color: { argb: "FF4B5563" } };
  return sheet;
}

function writeHeader(sheet: ExcelJS.Worksheet, columns: readonly Column[], row = HEADER_ROW): void {
  columns.forEach((column, offset) => {
    const cell = sheet.getCell(row, offset + 2);
    cell.value = column.header;
    cell.font = { bold: true, color: { argb: HEADER_FONT } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: "middle", wrapText: true };
    sheet.getColumn(offset + 2).width = column.width;
  });
  sheet.getRow(row).height = 28;
}

function applyLists(sheet: ExcelJS.Worksheet, columns: readonly Column[]): void {
  columns.forEach((column, offset) => {
    if (column.list === undefined) {
      return;
    }
    const formula = `"${column.list.join(",")}"`;
    for (let row = FIRST_DATA_ROW; row < FIRST_DATA_ROW + VALIDATION_ROWS; row += 1) {
      sheet.getCell(row, offset + 2).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [formula],
        showErrorMessage: true,
        errorTitle: "Giá trị không hợp lệ",
        error: `Chọn một trong: ${column.list.join(", ")}`,
      };
    }
  });
}

function writeRows(sheet: ExcelJS.Worksheet, rows: readonly (readonly (string | number)[])[], wrap: readonly number[] = []): void {
  rows.forEach((values, rowOffset) => {
    values.forEach((value, columnOffset) => {
      const cell = sheet.getCell(FIRST_DATA_ROW + rowOffset, columnOffset + 2);
      cell.value = value;
      cell.alignment = { vertical: "top", wrapText: wrap.includes(columnOffset) };
    });
  });
}

const LEVEL_COLUMNS: readonly Column[] = [
  { header: "Mã câu", width: 17 },
  { header: "Câu hỏi", width: 70 },
  { header: "Dạng câu", width: 16, list: KIND_TEXT },
  { header: "Cụm kiến thức", width: 16, list: CLUSTER_TEXT },
  { header: "Chủ đề", width: 24 },
  { header: "Ngành", width: 14, list: INDUSTRY_TEXT },
  { header: "Lựa chọn A", width: 40 },
  { header: "Lựa chọn B", width: 40 },
  { header: "Lựa chọn C", width: 40 },
  { header: "Lựa chọn D", width: 40 },
  { header: "Đáp án đúng", width: 14 },
  { header: "Giải thích", width: 56 },
  { header: "Mã học liệu", width: 20 },
  { header: "Bắt buộc học", width: 14, list: YES_NO },
  { header: "Giây tối thiểu", width: 14 },
  { header: "Mã điều kiện học", width: 20 },
  { header: "Điểm", width: 8 },
  { header: "Nguồn hoặc căn cứ", width: 40 },
  { header: "Trạng thái", width: 14, list: APPROVAL_TEXT },
  { header: "Người duyệt", width: 20 },
  { header: "Ngày cập nhật", width: 16 },
  { header: "Ghi chú", width: 40 },
  { header: DOMAIN_HEADER, width: 20, list: DOMAIN_TEXT },
];

function kindText(question: ParsedQuestion): string {
  if (question.format === "image") {
    return "Hình ảnh";
  }
  if (question.format === "video") {
    return "Video";
  }
  return question.answerKey.length > 1 ? "Nhiều đáp án" : "Một đáp án";
}

function questionRow(question: ParsedQuestion): (string | number)[] {
  return [
    question.code,
    question.prompt,
    kindText(question),
    question.cluster === "esg" ? "ESG" : "Nền tảng",
    question.topic,
    INDUSTRY_BY_VALUE[question.industry] ?? "Chung",
    question.options[0] ?? "",
    question.options[1] ?? "",
    question.options[2] ?? "",
    question.options[3] ?? "",
    question.answerKey.map((index) => LETTERS[index] ?? "").join("|"),
    question.explanation,
    question.assetCode ?? "",
    question.requiredStudy ? "Có" : "Không",
    question.minSeconds,
    question.requiredAssetCode ?? "",
    question.points,
    question.source,
    APPROVAL_BY_VALUE[question.approval] ?? "Chờ duyệt",
    question.reviewer ?? "",
    question.reviewedOn ?? "",
    question.note ?? "",
    question.domain === null ? "" : question.domain.toUpperCase(),
  ];
}

const ASSET_COLUMNS: readonly Column[] = [
  { header: "Mã học liệu", width: 24 },
  { header: "Loại", width: 12, list: ["Ảnh", "Video"] },
  { header: "Tên học liệu", width: 44 },
  { header: "Thời lượng giây", width: 16 },
  { header: "Bắt buộc nền tảng", width: 18, list: YES_NO },
  { header: "Trạng thái", width: 16, list: APPROVAL_TEXT },
  { header: "Nội dung", width: 80 },
];

const TASK_COLUMNS: readonly Column[] = [
  { header: "Mã bài", width: 16 },
  { header: "Level", width: 8 },
  { header: "Ngành", width: 14, list: INDUSTRY_TEXT },
  { header: "Tên bài", width: 44 },
  { header: "Sản phẩm cần nộp", width: 70 },
  { header: "Hình thức", width: 32 },
  { header: "Điều kiện", width: 60 },
];

const RUBRIC_COLUMNS: readonly Column[] = [
  { header: "Mã tiêu chí", width: 18 },
  { header: "Mã bài", width: 16 },
  { header: "Tiêu chí", width: 44 },
  { header: "Trọng số %", width: 14 },
  { header: "Bắt buộc >=2", width: 16, list: YES_NO },
  { header: "Mô tả yêu cầu", width: 70 },
];

const CONFIG_ROWS: readonly { key: string; note: string; value: (config: LearningConfig) => string | number }[] = [
  { key: "open_levels", note: "Các cấp đang mở cho học viên, ngăn bằng | (ví dụ 1|2|3|4|5). Cấp 2 trở lên cần có bài thực hành.", value: (config) => config.openLevels.join("|") },
  { key: "platform_score_share", note: "Tỷ trọng điểm phần nền tảng trong điểm trắc nghiệm.", value: (config) => config.platformScoreShare },
  { key: "overall_pass_rate", note: "Ngưỡng đạt tổng điểm trắc nghiệm (0 đến 1).", value: (config) => config.overallPassRate },
  { key: "platform_pass_rate", note: "Ngưỡng đạt riêng phần nền tảng (0 đến 1).", value: (config) => config.platformPassRate },
  { key: "mandatory_videos", note: "Mã video bắt buộc, ngăn bằng |.", value: (config) => config.mandatoryVideos.join("|") },
  { key: "unique_watched_ratio", note: "Tỷ lệ nội dung video duy nhất phải xem (1 là 100%).", value: (config) => config.videoCoverageRatio },
  { key: "playback_max_speed", note: "Tốc độ phát tối đa được tính.", value: (config) => config.videoMaxSpeed },
  { key: "read_active_seconds", note: "Số giây hoạt động tối thiểu khi đọc ảnh bắt buộc.", value: (config) => config.readActiveSeconds },
  { key: "gate_version", note: "Phiên bản điều kiện học bắt buộc; đổi để yêu cầu học viên học lại.", value: (config) => config.gateVersion },
  { key: "retry_cooldown_hours", note: "Số giờ chờ trước khi thi lại sau khi chưa đạt.", value: (config) => config.retryCooldownHours },
];

function writeConfig(workbook: ExcelJS.Workbook, config: LearningConfig): void {
  const sheet = sheetWithFrame(workbook, CONFIG_TAB, "Cấu hình học, thi và điều kiện", "Sửa cột Giá trị. Không đổi cột Mã cấu hình.");
  writeHeader(sheet, [
    { header: "Mã cấu hình", width: 30 },
    { header: "Giá trị", width: 30 },
    { header: "Quy tắc áp dụng", width: 90 },
  ]);
  CONFIG_ROWS.forEach((row, offset) => {
    sheet.getCell(FIRST_DATA_ROW + offset, 2).value = row.key;
    sheet.getCell(FIRST_DATA_ROW + offset, 3).value = row.value(config);
    sheet.getCell(FIRST_DATA_ROW + offset, 4).value = row.note;
    sheet.getCell(FIRST_DATA_ROW + offset, 4).alignment = { wrapText: true, vertical: "top" };
  });
  const matrixTitle = FIRST_DATA_ROW + CONFIG_ROWS.length + 2;
  sheet.getCell(matrixTitle, 2).value = "Ma trận đề thi";
  sheet.getCell(matrixTitle, 2).font = { bold: true, size: 13, color: { argb: HEADER_FILL } };
  const header = matrixTitle + 2;
  writeHeader(
    sheet,
    [
      { header: "Level", width: 30 },
      { header: "Tổng câu", width: 30 },
      { header: "Câu ESG", width: 90 },
      { header: "Câu nền tảng", width: 16 },
      { header: "Phút làm bài", width: 16 },
      { header: "Điều kiện bổ sung", width: 60 },
    ],
    header,
  );
  LEARNING_LEVELS.forEach((level, offset) => {
    const row = config.matrix[String(level)] ?? DEFAULT_MATRIX[String(level)];
    const values = [level, row?.total ?? 0, row?.esg ?? 0, row?.platform ?? 0, row?.minutes ?? 0, row?.note ?? ""];
    values.forEach((value, column) => {
      sheet.getCell(header + 1 + offset, column + 2).value = value;
    });
  });
  sheet.getColumn(2).width = 30;
  sheet.getColumn(3).width = 30;
  sheet.getColumn(4).width = 90;
}

function writePractice(workbook: ExcelJS.Workbook, tasks: readonly PracticeTask[]): void {
  const taskSheet = sheetWithFrame(
    workbook,
    PRACTICE_TAB,
    "Bài thực hành theo cấp",
    "Mỗi bài cần tiêu chí tương ứng ở tab RUBRIC (tổng trọng số bằng 100). Level 4 cần một bài cho mỗi ngành.",
  );
  writeHeader(taskSheet, TASK_COLUMNS);
  applyLists(taskSheet, TASK_COLUMNS);
  writeRows(
    taskSheet,
    tasks.map((task) => [
      task.code,
      task.level,
      INDUSTRY_BY_VALUE[task.industry] ?? "Chung",
      task.title,
      task.deliverables,
      task.format,
      task.condition,
    ]),
    [3, 4, 5, 6],
  );
  const rubricSheet = sheetWithFrame(
    workbook,
    RUBRIC_TAB,
    "Tiêu chí chấm bài thực hành",
    "Điểm chấm từ 0 đến 4 cho từng tiêu chí. Đạt khi từ 80/100 và mọi tiêu chí bắt buộc từ 2.",
  );
  writeHeader(rubricSheet, RUBRIC_COLUMNS);
  applyLists(rubricSheet, RUBRIC_COLUMNS);
  writeRows(
    rubricSheet,
    tasks.flatMap((task) =>
      task.criteria.map((criterion) => [
        criterion.code,
        task.code,
        criterion.title,
        criterion.weight,
        criterion.required ? "Có" : "Không",
        criterion.description,
      ]),
    ),
    [2, 5],
  );
}

const GUIDE_LINES: readonly (readonly [string, string])[] = [
  ["Cách dùng", "Điền từng tab rồi nhập lại ở trang quản trị Học và chứng nhận. Có thể sửa trực tiếp trên web thay vì sửa file."],
  ["LEVEL_1 đến LEVEL_5", "Mỗi dòng một câu. Mã câu dạng L1-ESG-001 (câu ESG) hoặc L1-ERO-001 (câu nền tảng); số cấp trong mã phải khớp tab."],
  ["Dạng câu", "Một đáp án, Nhiều đáp án, Hình ảnh, Video. Hình ảnh và Video bắt buộc có Mã học liệu."],
  ["Đáp án đúng", "Chữ A đến D. Nhiều đáp án ngăn bằng dấu |, ví dụ A|C."],
  ["Ngành", "Chung cho mọi câu; chỉ Level 4 được có câu theo ngành (Sản xuất, Giáo dục, Thực phẩm, Lưu trú), mỗi ngành tối thiểu 4 câu ESG."],
  ["Nhóm năng lực", "ENVIRONMENT, SOCIAL, GOVERNANCE, DATA_EVIDENCE hoặc REPORTING_ACTION. Production yêu cầu đủ."],
  ["Trạng thái", "Chờ duyệt, Cần sửa, Đã duyệt, Từ chối. Production chỉ dùng câu Đã duyệt."],
  ["HOC_LIEU", "Mỗi ảnh hoặc video một dòng, mã dạng IMG-XXX hoặc VID-XXX. Video cần Thời lượng giây lớn hơn 0. Tệp ảnh, video tải lên trên web."],
  ["BAI_THUC_HANH và RUBRIC", "Bài thực hành cho Level 2 đến 5. Tổng trọng số tiêu chí của mỗi bài bằng 100."],
  ["CAU_HINH", "Ngưỡng đạt, thời gian chờ thi lại, video bắt buộc, ma trận đề và open_levels (các cấp đang mở)."],
];

function writeGuide(workbook: ExcelJS.Workbook): void {
  const sheet = sheetWithFrame(workbook, GUIDE_TAB, "Hướng dẫn điền file", "Tab này không được nhập vào hệ thống.");
  writeHeader(sheet, [
    { header: "Mục", width: 28 },
    { header: "Cách điền", width: 120 },
  ]);
  writeRows(sheet, GUIDE_LINES, [1]);
}

export function templateData(): WorkbookData {
  return {
    contentVersion: null,
    config: {
      gateVersion: "ERO-ONBOARD-1.0",
      overallPassRate: 0.8,
      platformPassRate: 0.8,
      platformScoreShare: 0.2,
      mandatoryVideos: ["VID-START", "VID-BRAND", "VID-ACTION", "VID-CYCLE"],
      videoCoverageRatio: 1,
      videoMaxSpeed: 1,
      readActiveSeconds: 45,
      retryCooldownHours: 12,
      openLevels: [1],
      matrix: Object.fromEntries(Object.entries(DEFAULT_MATRIX).map(([level, row]) => [level, { ...row }])),
      practiceTasks: [
        {
          code: "P2",
          level: 2,
          industry: "general",
          title: "Ví dụ: Lập kế hoạch thu thập dữ liệu ESG",
          deliverables: "Tóm tắt kế hoạch, bảng dữ liệu và minh chứng đính kèm.",
          format: "Văn bản, liên kết hoặc tệp PDF",
          condition: "Đạt từ 80/100 và mọi tiêu chí bắt buộc từ 2/4.",
          criteria: [
            { code: "P2-C1", title: "Xác định đúng chỉ số cần thu thập", weight: 30, required: true, description: "Chỉ số phù hợp với hoạt động của doanh nghiệp." },
            { code: "P2-C2", title: "Nguồn dữ liệu và minh chứng", weight: 30, required: true, description: "Nêu nguồn và bằng chứng cho từng chỉ số." },
            { code: "P2-C3", title: "Trình bày rõ ràng", weight: 20, required: false, description: "Bố cục dễ đọc, đủ nội dung." },
            { code: "P2-C4", title: "Kế hoạch hành động", weight: 20, required: false, description: "Có đầu việc, người phụ trách và thời hạn." },
          ],
        },
      ],
    },
    assets: [
      { code: "VID-START", kind: "video", title: "Ví dụ: Bắt đầu với ESG Report Online", description: "", durationSeconds: 60, mandatoryPlatform: true, approval: "pending" },
      { code: "VID-BRAND", kind: "video", title: "Ví dụ: Thương hiệu báo cáo", description: "", durationSeconds: 60, mandatoryPlatform: true, approval: "pending" },
      { code: "VID-ACTION", kind: "video", title: "Ví dụ: Đề xuất và đầu việc", description: "", durationSeconds: 60, mandatoryPlatform: true, approval: "pending" },
      { code: "VID-CYCLE", kind: "video", title: "Ví dụ: Chu kỳ cập nhật báo cáo", description: "", durationSeconds: 60, mandatoryPlatform: true, approval: "pending" },
      { code: "IMG-EXAMPLE", kind: "image", title: "Ví dụ: Ảnh minh họa", description: "", durationSeconds: 0, mandatoryPlatform: false, approval: "pending" },
    ],
    questions: [
      {
        code: "L1-ESG-001",
        level: 1,
        industry: "general",
        cluster: "esg",
        domain: "environment",
        format: "text",
        topic: "Ví dụ chủ đề",
        prompt: "Ví dụ: Chỉ số nào sau đây thuộc nhóm môi trường?",
        options: ["Lượng điện tiêu thụ", "Số giờ đào tạo", "Tỷ lệ thành viên độc lập", "Số khiếu nại"],
        answerKey: [0],
        explanation: "Điện năng là chỉ số môi trường.",
        assetCode: null,
        requiredStudy: false,
        requiredAssetCode: null,
        minSeconds: 0,
        points: 1,
        source: "",
        approval: "pending",
        reviewer: null,
        reviewedOn: null,
        note: "Dòng ví dụ, hãy xóa hoặc sửa trước khi nhập.",
        position: 1,
      },
      {
        code: "L1-ERO-001",
        level: 1,
        industry: "general",
        cluster: "platform",
        domain: "reporting_action",
        format: "text",
        topic: "Ví dụ nền tảng",
        prompt: "Ví dụ câu nhiều đáp án: Những việc nào cần làm trước khi xuất báo cáo?",
        options: ["Kiểm tra dữ liệu", "Bỏ qua minh chứng", "Xem lại thương hiệu báo cáo", "Xóa bản nháp"],
        answerKey: [0, 2],
        explanation: "",
        assetCode: null,
        requiredStudy: false,
        requiredAssetCode: null,
        minSeconds: 0,
        points: 1,
        source: "",
        approval: "pending",
        reviewer: null,
        reviewedOn: null,
        note: "Dòng ví dụ, hãy xóa hoặc sửa trước khi nhập.",
        position: 2,
      },
    ],
  };
}

export async function buildLearningWorkbook(data: WorkbookData): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ESG Report Online";

  const overview = sheetWithFrame(workbook, OVERVIEW_TAB, "Ngân hàng câu hỏi ESG cá nhân", "");
  overview.getCell("B5").value =
    data.contentVersion === null ? "" : `Phiên bản nội dung: ${data.contentVersion}.`;
  writeHeader(overview, [
    { header: "Level", width: 10 },
    { header: "Tên cấp", width: 44 },
    { header: "Tổng câu", width: 14 },
    { header: "Kiến thức ESG", width: 16 },
    { header: "Câu nền tảng", width: 16 },
  ]);
  LEARNING_LEVELS.forEach((level, offset) => {
    const own = data.questions.filter((question) => question.level === level);
    const values = [
      level,
      `${LEVEL_NAMES[level] ?? ""} - ${LEVEL_TITLES[level] ?? ""}`,
      own.length,
      own.filter((question) => question.cluster === "esg").length,
      own.filter((question) => question.cluster === "platform").length,
    ];
    values.forEach((value, column) => {
      overview.getCell(FIRST_DATA_ROW + offset, column + 2).value = value;
    });
  });

  for (const { level, tab } of LEVEL_TABS) {
    const sheet = sheetWithFrame(
      workbook,
      tab,
      `Level ${level}: ${LEVEL_NAMES[level] ?? ""} - ${LEVEL_TITLES[level] ?? ""}`,
      "Mỗi dòng một câu hỏi. Xem tab HUONG_DAN để biết giá trị hợp lệ.",
    );
    writeHeader(sheet, LEVEL_COLUMNS);
    applyLists(sheet, LEVEL_COLUMNS);
    writeRows(
      sheet,
      data.questions.filter((question) => question.level === level).map(questionRow),
      [1, 4, 6, 7, 8, 9, 11, 17, 21],
    );
  }

  writeConfig(workbook, data.config);

  const assetSheet = sheetWithFrame(workbook, ASSETS_TAB, "Học liệu: ảnh, video và căn cứ", "Tệp ảnh, video tải lên ở trang quản trị sau khi nhập.");
  writeHeader(assetSheet, ASSET_COLUMNS);
  applyLists(assetSheet, ASSET_COLUMNS);
  writeRows(
    assetSheet,
    data.assets.map((asset) => [
      asset.code,
      asset.kind === "video" ? "Video" : "Ảnh",
      asset.title,
      asset.durationSeconds,
      asset.mandatoryPlatform ? "Có" : "Không",
      APPROVAL_BY_VALUE[asset.approval] ?? "Chờ duyệt",
      asset.description,
    ]),
    [2, 6],
  );

  writePractice(workbook, data.config.practiceTasks ?? []);
  writeGuide(workbook);

  const output = await workbook.xlsx.writeBuffer();
  return Buffer.from(output);
}
