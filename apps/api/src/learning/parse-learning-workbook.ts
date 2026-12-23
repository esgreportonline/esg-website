import ExcelJS from "exceljs";

import type {
  LearningApproval,
  LearningConfig,
  LearningDomain,
  LearningIndustry,
  LearningMatrixRow,
  PracticeCriterion,
  PracticeTask,
} from "../database/schema/index.js";
import { cellText } from "../question-bank/xlsx-tables.js";
import {
  APPROVAL_LABELS,
  ASSETS_HEADER,
  ASSETS_TAB,
  CONFIG_HEADER,
  CONFIG_TAB,
  DOMAIN_HEADER,
  DOMAIN_LABELS,
  INDUSTRY_LABELS,
  LEARNING_OPEN_LEVELS,
  LEVEL_TABS,
  OVERVIEW_TAB,
  PRACTICE_HEADER,
  PRACTICE_TAB,
  QUESTIONS_HEADER,
  RUBRIC_HEADER,
  RUBRIC_TAB,
} from "./learning.constants.js";
import type { LearningIssue, ParsedAsset, ParsedLearning, ParsedQuestion } from "./learning.types.js";

type Grid = string[][];

const HEADER_SEARCH_LIMIT = 30;
const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export const DEFAULT_CONFIG: LearningConfig = {
  gateVersion: "ERO-ONBOARD-1.0",
  overallPassRate: 0.8,
  platformPassRate: 0.8,
  platformScoreShare: 0.2,
  mandatoryVideos: ["VID-START", "VID-BRAND", "VID-ACTION", "VID-CYCLE"],
  videoCoverageRatio: 1,
  videoMaxSpeed: 1,
  readActiveSeconds: 45,
  retryCooldownHours: 12,
  openLevels: [...LEARNING_OPEN_LEVELS],
  matrix: {},
};

function toGrid(sheet: ExcelJS.Worksheet): Grid {
  const grid: Grid = [];
  for (let rowIndex = 1; rowIndex <= sheet.rowCount; rowIndex += 1) {
    const row = sheet.getRow(rowIndex);
    const cells: string[] = [];
    for (let column = 1; column <= sheet.columnCount; column += 1) {
      cells.push(cellText(row.getCell(column).value).normalize("NFC"));
    }
    grid.push(cells);
  }
  return grid;
}

function findHeaderRow(grid: Grid, first: string, limit = HEADER_SEARCH_LIMIT): number {
  for (let index = 0; index < Math.min(grid.length, limit); index += 1) {
    if ((grid[index] ?? []).includes(first)) {
      return index;
    }
  }
  return -1;
}

interface Table {
  headers: string[];
  rows: { rowNumber: number; cells: Record<string, string> }[];
}

function readTable(grid: Grid, first: string): Table | null {
  const headerIndex = findHeaderRow(grid, first);
  if (headerIndex < 0) {
    return null;
  }
  const headers = grid[headerIndex] ?? [];
  const rows: Table["rows"] = [];
  for (let index = headerIndex + 1; index < grid.length; index += 1) {
    const source = grid[index] ?? [];
    const cells: Record<string, string> = {};
    let hasValue = false;
    headers.forEach((header, offset) => {
      if (header === "" || header in cells) {
        return;
      }
      const value = source[offset] ?? "";
      if (value !== "") {
        hasValue = true;
      }
      cells[header] = value;
    });
    if (hasValue) {
      rows.push({ rowNumber: index + 1, cells });
    }
  }
  return { headers, rows };
}

function number(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function integer(value: string | undefined, fallback: number): number {
  return Math.round(number(value, fallback));
}

function yes(value: string | undefined): boolean {
  return (value ?? "").trim().toLowerCase() === "có";
}

function parseConfig(grid: Grid | null, issues: LearningIssue[]): LearningConfig {
  const config: LearningConfig = { ...DEFAULT_CONFIG, matrix: {} };
  if (grid === null) {
    issues.push({
      severity: "warning",
      tab: CONFIG_TAB,
      row: null,
      message: "Không thấy tab CAU_HINH; dùng cấu hình mặc định.",
    });
    return config;
  }
  const table = readTable(grid, CONFIG_HEADER);
  const values = new Map<string, string>();
  for (const row of table?.rows ?? []) {
    const key = row.cells[CONFIG_HEADER] ?? "";
    if (/^[a-z_]+$/.test(key)) {
      values.set(key, row.cells["Giá trị"] ?? "");
    }
  }
  config.gateVersion = values.get("gate_version") || config.gateVersion;
  config.overallPassRate = number(values.get("overall_pass_rate"), config.overallPassRate);
  config.platformPassRate = number(values.get("platform_pass_rate"), config.platformPassRate);
  config.platformScoreShare = number(values.get("platform_score_share"), config.platformScoreShare);
  config.videoCoverageRatio = number(values.get("unique_watched_ratio"), config.videoCoverageRatio);
  config.videoMaxSpeed = number(values.get("playback_max_speed"), config.videoMaxSpeed);
  config.readActiveSeconds = number(values.get("read_active_seconds"), config.readActiveSeconds);
  config.retryCooldownHours = number(values.get("retry_cooldown_hours"), config.retryCooldownHours);
  const videos = (values.get("mandatory_videos") ?? "")
    .split("|")
    .map((code) => code.trim())
    .filter((code) => code !== "");
  if (videos.length > 0) {
    config.mandatoryVideos = videos;
  }
  const openText = (values.get("open_levels") ?? "").trim();
  if (openText !== "") {
    const levels = openText
      .split(/[|,;\s]+/u)
      .filter((part) => part !== "")
      .map((part) => Number(part));
    if (levels.length > 0 && levels.every((level) => Number.isInteger(level) && level >= 1 && level <= 5)) {
      config.openLevels = [...new Set(levels)].sort((a, b) => a - b);
    } else {
      issues.push({
        severity: "error",
        tab: CONFIG_TAB,
        row: null,
        message: "open_levels chỉ gồm các số từ 1 đến 5, ngăn bằng dấu |.",
      });
    }
  }

  const scalarProblems: string[] = [];
  for (const [name, value] of [
    ["overall_pass_rate", config.overallPassRate],
    ["platform_pass_rate", config.platformPassRate],
    ["platform_score_share", config.platformScoreShare],
    ["unique_watched_ratio", config.videoCoverageRatio],
  ] as const) {
    if (!(value >= 0 && value <= 1)) {
      scalarProblems.push(`${name} phải nằm trong khoảng 0 đến 1.`);
    }
  }
  if (!(config.videoMaxSpeed > 0)) {
    scalarProblems.push("playback_max_speed phải lớn hơn 0.");
  }
  for (const [name, value] of [
    ["read_active_seconds", config.readActiveSeconds],
    ["retry_cooldown_hours", config.retryCooldownHours],
  ] as const) {
    if (!Number.isInteger(value) || value < 0) {
      scalarProblems.push(`${name} phải là số nguyên không âm.`);
    }
  }
  for (const message of scalarProblems) {
    issues.push({ severity: "error", tab: CONFIG_TAB, row: null, message });
  }

  const matrixHeader = findHeaderRow(grid, "Phút làm bài", grid.length);
  if (matrixHeader < 0) {
    issues.push({
      severity: "error",
      tab: CONFIG_TAB,
      row: null,
      message: "Thiếu bảng ma trận đề thi (cột “Phút làm bài”).",
    });
    return config;
  }
  const header = grid[matrixHeader] ?? [];
  const column = (name: string): number => header.indexOf(name);
  for (let index = matrixHeader + 1; index < grid.length; index += 1) {
    const row = grid[index] ?? [];
    const level = Math.round(Number(row[column("Level")] ?? ""));
    if (!Number.isInteger(level) || level < 1 || level > 5) {
      continue;
    }
    const entry: LearningMatrixRow = {
      total: integer(row[column("Tổng câu")], 0),
      esg: integer(row[column("Câu ESG")], 0),
      platform: integer(row[column("Câu nền tảng")], 0),
      minutes: integer(row[column("Phút làm bài")], 0),
      note: row[column("Điều kiện bổ sung")] ?? "",
    };
    if (entry.minutes < 0) {
      issues.push({
        severity: "error",
        tab: CONFIG_TAB,
        row: index + 1,
        message: `Level ${level}: phút làm bài không được âm.`,
      });
    }
    if (entry.total !== entry.esg + entry.platform || entry.total <= 0) {
      issues.push({
        severity: "error",
        tab: CONFIG_TAB,
        row: index + 1,
        message: `Level ${level}: tổng câu phải bằng câu ESG cộng câu nền tảng.`,
      });
    }
    config.matrix[String(level)] = entry;
  }
  for (const { level } of LEVEL_TABS) {
    if (config.matrix[String(level)] === undefined) {
      issues.push({
        severity: "error",
        tab: CONFIG_TAB,
        row: null,
        message: `Thiếu dòng ma trận đề thi cho Level ${level}.`,
      });
    }
  }
  return config;
}

function approvalOf(text: string): LearningApproval | null {
  return APPROVAL_LABELS[text.trim().toLowerCase()] ?? null;
}

function parseAssets(grid: Grid | null, issues: LearningIssue[]): ParsedAsset[] {
  const table = grid === null ? null : readTable(grid, ASSETS_HEADER);
  if (table === null) {
    issues.push({ severity: "error", tab: ASSETS_TAB, row: null, message: "Không đọc được tab HOC_LIEU." });
    return [];
  }
  const assets: ParsedAsset[] = [];
  const seen = new Set<string>();
  for (const row of table.rows) {
    const code = row.cells[ASSETS_HEADER] ?? "";
    if (!/^(IMG|VID)-[A-Z0-9-]+$/.test(code)) {
      continue;
    }
    const type = (row.cells["Loại"] ?? "").trim().toLowerCase();
    const kind = type === "ảnh" ? "image" : type === "video" ? "video" : null;
    const approval = approvalOf(row.cells["Trạng thái"] ?? "");
    const fail = (message: string): void => {
      issues.push({ severity: "error", tab: ASSETS_TAB, row: row.rowNumber, message: `${code}: ${message}` });
    };
    if (seen.has(code)) {
      fail("mã học liệu bị trùng.");
      continue;
    }
    seen.add(code);
    if (kind === null) {
      fail("cột Loại phải là Ảnh hoặc Video.");
      continue;
    }
    if (approval === null) {
      fail("cột Trạng thái không hợp lệ.");
    }
    const durationSeconds = integer(row.cells["Thời lượng giây"], 0);
    if (kind === "video" && durationSeconds <= 0) {
      fail("video phải có thời lượng giây lớn hơn 0.");
    }
    assets.push({
      code,
      kind,
      title: row.cells["Tên học liệu"] ?? code,
      description: row.cells["Nội dung"] ?? "",
      durationSeconds: kind === "video" ? durationSeconds : 0,
      mandatoryPlatform: yes(row.cells["Bắt buộc nền tảng"]),
      approval: approval ?? "pending",
    });
  }
  return assets;
}

function parsePractice(taskGrid: Grid | null, rubricGrid: Grid | null, issues: LearningIssue[]): PracticeTask[] {
  const taskTable = taskGrid === null ? null : readTable(taskGrid, PRACTICE_HEADER);
  const rubricTable = rubricGrid === null ? null : readTable(rubricGrid, RUBRIC_HEADER);
  if (taskTable === null || rubricTable === null) {
    issues.push({
      severity: "warning",
      tab: PRACTICE_TAB,
      row: null,
      message: "Không đọc được tab BAI_THUC_HANH hoặc RUBRIC; Level 2 đến 5 chưa có bài thực hành.",
    });
    return [];
  }
  const criteria = new Map<string, PracticeCriterion[]>();
  for (const row of rubricTable.rows) {
    const code = row.cells[RUBRIC_HEADER] ?? "";
    const taskCode = (row.cells["Mã bài"] ?? "").trim();
    if (!/^P[0-9][A-Z0-9-]*-C[0-9]+$/.test(code) || taskCode === "") {
      continue;
    }
    const list = criteria.get(taskCode) ?? [];
    if (list.some((item) => item.code === code)) {
      issues.push({ severity: "error", tab: RUBRIC_TAB, row: row.rowNumber, message: `${code}: mã tiêu chí bị trùng.` });
      continue;
    }
    const weight = number(row.cells["Trọng số %"], 0);
    if (weight <= 0 || weight > 100) {
      issues.push({ severity: "error", tab: RUBRIC_TAB, row: row.rowNumber, message: `${code}: trọng số phải lớn hơn 0 và không quá 100.` });
    }
    list.push({
      code,
      title: row.cells["Tiêu chí"] ?? code,
      weight,
      required: yes(row.cells["Bắt buộc >=2"]),
      description: row.cells["Mô tả yêu cầu"] ?? "",
    });
    criteria.set(taskCode, list);
  }
  const tasks: PracticeTask[] = [];
  const seen = new Set<string>();
  const scopes = new Map<string, string>();
  for (const row of taskTable.rows) {
    const code = row.cells[PRACTICE_HEADER] ?? "";
    if (!/^P[0-9][A-Z0-9-]*$/.test(code)) {
      continue;
    }
    const fail = (message: string): void => {
      issues.push({ severity: "error", tab: PRACTICE_TAB, row: row.rowNumber, message: `${code}: ${message}` });
    };
    if (seen.has(code)) {
      fail("mã bài bị trùng.");
      continue;
    }
    seen.add(code);
    const level = integer(row.cells["Level"], 0);
    if (level < 2 || level > 5) {
      fail("cột Level phải từ 2 đến 5.");
      continue;
    }
    const industryText = (row.cells["Ngành"] ?? "").trim().toLowerCase();
    const industry = INDUSTRY_LABELS[industryText] ?? (level === 5 ? "general" : null);
    if (industry === null) {
      fail("cột Ngành không hợp lệ.");
      continue;
    }
    const scope = `${level}|${industry}`;
    if (scopes.has(scope)) {
      fail(`đã có bài ${scopes.get(scope) ?? ""} cho cùng Level và Ngành.`);
      continue;
    }
    scopes.set(scope, code);
    const own = criteria.get(code) ?? [];
    const total = own.reduce((sum, item) => sum + item.weight, 0);
    if (own.length === 0) {
      fail("chưa có tiêu chí chấm trong tab RUBRIC.");
    } else if (Math.abs(total - 100) > 0.01) {
      fail(`tổng trọng số tiêu chí là ${total}, cần bằng 100.`);
    }
    tasks.push({
      code,
      level,
      industry,
      title: row.cells["Tên bài"] ?? code,
      deliverables: row.cells["Sản phẩm cần nộp"] ?? "",
      format: row.cells["Hình thức"] ?? "",
      condition: row.cells["Điều kiện"] ?? "",
      criteria: own,
    });
  }
  for (const code of criteria.keys()) {
    if (!seen.has(code)) {
      issues.push({ severity: "warning", tab: RUBRIC_TAB, row: null, message: `Tiêu chí của bài ${code} không có bài tương ứng.` });
    }
  }
  return tasks;
}

function parseAnswerKey(raw: string): { key: number[]; valid: boolean } {
  const parts = raw
    .split("|")
    .map((part) => part.trim().toUpperCase())
    .filter((part) => part !== "");
  const key = parts.map((part) => OPTION_LETTERS.indexOf(part as (typeof OPTION_LETTERS)[number]));
  const valid = key.length > 0 && key.every((index) => index >= 0) && new Set(key).size === key.length;
  return { key: [...key].sort((a, b) => a - b), valid };
}

function parseQuestions(
  tab: string,
  level: number,
  grid: Grid | null,
  assetCodes: ReadonlySet<string>,
  issues: LearningIssue[],
): ParsedQuestion[] {
  const table = grid === null ? null : readTable(grid, QUESTIONS_HEADER);
  if (table === null) {
    issues.push({ severity: "error", tab, row: null, message: `Không đọc được tab ${tab}.` });
    return [];
  }
  const questions: ParsedQuestion[] = [];
  for (const row of table.rows) {
    const code = row.cells[QUESTIONS_HEADER] ?? "";
    const problem = (message: string): void => {
      issues.push({ severity: "error", tab, row: row.rowNumber, message: `${code || "(chưa có mã)"}: ${message}` });
    };
    if (!new RegExp(`^L${level}-[A-Z]+-\\d{3}$`).test(code)) {
      problem(`mã câu phải có dạng L${level}-ESG-001.`);
      continue;
    }
    const kindLabel = (row.cells["Dạng câu"] ?? "").trim().toLowerCase();
    const format = kindLabel === "hình ảnh" ? "image" : kindLabel === "video" ? "video" : "text";
    if (!["một đáp án", "nhiều đáp án", "hình ảnh", "video"].includes(kindLabel)) {
      problem("cột Dạng câu không hợp lệ.");
    }
    const clusterText = (row.cells["Cụm kiến thức"] ?? "").trim().toLowerCase();
    const cluster = clusterText === "esg" ? "esg" : clusterText === "nền tảng" ? "platform" : null;
    if (cluster === null) {
      problem("cột Cụm kiến thức phải là ESG hoặc Nền tảng.");
      continue;
    }
    const industry: LearningIndustry | null = INDUSTRY_LABELS[(row.cells["Ngành"] ?? "").trim().toLowerCase()] ?? null;
    if (industry === null) {
      problem("cột Ngành không hợp lệ.");
      continue;
    }
    if (industry !== "general" && level !== 4) {
      problem("chỉ Level 4 được có câu theo ngành.");
    }
    const options = OPTION_LETTERS.map((letter) => row.cells[`Lựa chọn ${letter}`] ?? "");
    if (options.some((option) => option === "")) {
      problem("thiếu nội dung lựa chọn A đến D.");
    }
    const { key, valid } = parseAnswerKey(row.cells["Đáp án đúng"] ?? "");
    if (!valid) {
      problem("cột Đáp án đúng chỉ được gồm A, B, C, D (nhiều đáp án ngăn bằng |).");
    }
    const prompt = row.cells["Câu hỏi"] ?? "";
    if (prompt === "") {
      problem("thiếu nội dung câu hỏi.");
    }
    const assetCode = (row.cells["Mã học liệu"] ?? "") || null;
    if (assetCode !== null && !assetCodes.has(assetCode)) {
      problem(`mã học liệu ${assetCode} không có trong tab HOC_LIEU.`);
    }
    if ((format === "image" || format === "video") && assetCode === null) {
      problem("câu dạng hình ảnh hoặc video phải có mã học liệu.");
    }
    const requiredAssetCode = (row.cells["Mã điều kiện học"] ?? "") || null;
    if (requiredAssetCode !== null && !assetCodes.has(requiredAssetCode)) {
      problem(`mã điều kiện học ${requiredAssetCode} không có trong tab HOC_LIEU.`);
    }
    const points = integer(row.cells["Điểm"], 1);
    if (points <= 0) {
      problem("điểm phải lớn hơn 0.");
    }
    const approval = approvalOf(row.cells["Trạng thái"] ?? "");
    if (approval === null) {
      problem("cột Trạng thái không hợp lệ.");
    }
    const domainText = (row.cells[DOMAIN_HEADER] ?? "").trim().toLowerCase();
    const domain: LearningDomain | null = domainText === "" ? null : (DOMAIN_LABELS[domainText] ?? null);
    if (domainText !== "" && domain === null) {
      problem(`cột ${DOMAIN_HEADER} có giá trị không hợp lệ.`);
    }
    questions.push({
      code,
      level,
      industry,
      cluster,
      domain,
      format,
      topic: row.cells["Chủ đề"] ?? "",
      prompt,
      options,
      answerKey: key,
      explanation: row.cells["Giải thích"] ?? "",
      assetCode,
      requiredStudy: yes(row.cells["Bắt buộc học"]),
      requiredAssetCode,
      minSeconds: integer(row.cells["Giây tối thiểu"], 0),
      points: Math.max(points, 1),
      source: row.cells["Nguồn hoặc căn cứ"] ?? "",
      approval: approval ?? "pending",
      reviewer: (row.cells["Người duyệt"] ?? "") || null,
      reviewedOn: (row.cells["Ngày cập nhật"] ?? "") || null,
      note: (row.cells["Ghi chú"] ?? "") || null,
      position: questions.length + 1,
    });
  }
  return questions;
}

function checkCrossRules(
  questions: readonly ParsedQuestion[],
  assets: readonly ParsedAsset[],
  config: LearningConfig,
  issues: LearningIssue[],
): void {
  const codes = new Map<string, number>();
  for (const question of questions) {
    codes.set(question.code, (codes.get(question.code) ?? 0) + 1);
  }
  for (const [code, count] of codes) {
    if (count > 1) {
      issues.push({ severity: "error", tab: "LEVEL", row: null, message: `${code}: mã câu bị trùng ${count} lần.` });
    }
  }
  const assetKinds = new Map(assets.map((asset) => [asset.code, asset.kind]));
  for (const code of config.mandatoryVideos) {
    if (assetKinds.get(code) !== "video") {
      issues.push({
        severity: "error",
        tab: CONFIG_TAB,
        row: null,
        message: `Video bắt buộc ${code} không có trong tab HOC_LIEU.`,
      });
    }
  }
  for (const question of questions) {
    if (question.requiredAssetCode !== null && assetKinds.get(question.requiredAssetCode) !== "video") {
      issues.push({
        severity: "error",
        tab: `LEVEL_${question.level}`,
        row: null,
        message: `${question.code}: mã điều kiện học phải là một video.`,
      });
    }
  }
  for (const { level, tab } of LEVEL_TABS) {
    const own = questions.filter((question) => question.level === level);
    if (own.length === 0) {
      continue;
    }
    const matrix = config.matrix[String(level)];
    if (matrix === undefined) {
      continue;
    }
    const general = own.filter((question) => question.industry === "general");
    const esg = general.filter((question) => question.cluster === "esg").length;
    const platform = general.filter((question) => question.cluster === "platform").length;
    if (level !== 4 && (esg < matrix.esg || platform < matrix.platform)) {
      issues.push({
        severity: "error",
        tab,
        row: null,
        message: `Không đủ câu để dựng đề: cần ${matrix.esg} câu ESG và ${matrix.platform} câu nền tảng, hiện có ${esg} và ${platform}.`,
      });
    }
    if (level === 4) {
      const industries: LearningIndustry[] = ["manufacturing", "education", "food", "hospitality"];
      for (const industry of industries) {
        const count = own.filter((question) => question.industry === industry && question.cluster === "esg").length;
        if (count < 4) {
          issues.push({
            severity: "error",
            tab,
            row: null,
            message: `Level 4 thiếu câu ngành: ${industry} có ${count}/4 câu ESG.`,
          });
        }
      }
      if (esg < 8 || platform < matrix.platform) {
        issues.push({
          severity: "error",
          tab,
          row: null,
          message: `Level 4 cần ít nhất 8 câu ESG chung và ${matrix.platform} câu nền tảng, hiện có ${esg} và ${platform}.`,
        });
      }
    }
  }
}

export async function parseLearningWorkbook(buffer: Buffer): Promise<ParsedLearning> {
  const issues: LearningIssue[] = [];
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    return {
      contentVersion: null,
      config: { ...DEFAULT_CONFIG, matrix: {} },
      practiceTasks: [],
      assets: [],
      questions: [],
      issues: [{ severity: "error", tab: "", row: null, message: "Không mở được file. Hãy chọn file Excel (.xlsx)." }],
    };
  }
  const gridOf = (name: string): Grid | null => {
    const sheet = workbook.getWorksheet(name);
    return sheet === undefined ? null : toGrid(sheet);
  };

  const overview = gridOf(OVERVIEW_TAB);
  let contentVersion: string | null = null;
  for (const row of overview ?? []) {
    const text = row.find((cell) => cell.includes("Phiên bản nội dung:")) ?? "";
    const match = /Phiên bản nội dung:\s*([0-9/.-]+)/.exec(text);
    if (match?.[1] !== undefined) {
      contentVersion = match[1].replace(/\.$/, "");
      break;
    }
  }

  const config = parseConfig(gridOf(CONFIG_TAB), issues);
  const practiceTasks = parsePractice(gridOf(PRACTICE_TAB), gridOf(RUBRIC_TAB), issues);
  const assets = parseAssets(gridOf(ASSETS_TAB), issues);
  const assetCodes = new Set(assets.map((asset) => asset.code));
  const questions: ParsedQuestion[] = [];
  for (const { level, tab } of LEVEL_TABS) {
    questions.push(...parseQuestions(tab, level, gridOf(tab), assetCodes, issues));
  }
  checkCrossRules(questions, assets, config, issues);

  const pending = questions.filter((question) => question.approval !== "approved").length;
  if (pending > 0) {
    issues.push({
      severity: "warning",
      tab: "LEVEL",
      row: null,
      message: `${pending}/${questions.length} câu chưa ở trạng thái Đã duyệt; production chỉ dùng câu đã duyệt.`,
    });
  }
  const noDomain = questions.filter((question) => question.domain === null).length;
  if (noDomain > 0) {
    issues.push({
      severity: "warning",
      tab: "LEVEL",
      row: null,
      message: `${noDomain} câu chưa có ${DOMAIN_HEADER}; cần đủ trước khi xuất bản ở production.`,
    });
  }
  return { contentVersion, config, practiceTasks, assets, questions, issues };
}
