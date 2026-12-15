import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { parseLearningWorkbook } from "./parse-learning-workbook.js";

const QUESTION_HEADERS = [
  "Mã câu", "Câu hỏi", "Dạng câu", "Cụm kiến thức", "Chủ đề", "Ngành", "Lựa chọn A", "Lựa chọn B",
  "Lựa chọn C", "Lựa chọn D", "Đáp án đúng", "Giải thích", "Mã học liệu", "Link ảnh", "Link video",
  "Bắt buộc học", "Giây tối thiểu", "Mã điều kiện học", "Điểm", "Nguồn hoặc căn cứ", "Trạng thái",
  "Người duyệt", "Ngày cập nhật", "Ghi chú", "Nhóm năng lực",
];

function questionRow(code: string, patch: Record<string, string>): string[] {
  const base: Record<string, string> = {
    "Mã câu": code, "Câu hỏi": "Câu hỏi mẫu", "Dạng câu": "Một đáp án", "Cụm kiến thức": "ESG",
    "Chủ đề": "Tổng quan", Ngành: "Chung", "Lựa chọn A": "a", "Lựa chọn B": "b", "Lựa chọn C": "c",
    "Lựa chọn D": "d", "Đáp án đúng": "D", "Giải thích": "gt", "Bắt buộc học": "Không",
    "Giây tối thiểu": "0", Điểm: "1", "Trạng thái": "Đã duyệt", "Nhóm năng lực": "environment",
  };
  const merged = { ...base, ...patch };
  return QUESTION_HEADERS.map((header) => merged[header] ?? "");
}

async function build(questions: string[][], matrix = true): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const config = workbook.addWorksheet("CAU_HINH");
  config.addRow([]);
  config.addRow(["", "Mã cấu hình", "Giá trị", "Quy tắc"]);
  config.addRow(["", "overall_pass_rate", "0.8", ""]);
  config.addRow(["", "mandatory_videos", "VID-START", ""]);
  if (matrix) {
    config.addRow([]);
    config.addRow(["", "Level", "Tổng câu", "Câu ESG", "Câu nền tảng", "Phút làm bài", "Điều kiện bổ sung"]);
    for (const level of [1, 2, 3, 4, 5]) {
      config.addRow(["", String(level), "3", "2", "1", "30", ""]);
    }
  }
  const assets = workbook.addWorksheet("HOC_LIEU");
  assets.addRow([]);
  assets.addRow(["", "Mã học liệu", "Loại", "Tên học liệu", "Link tệp", "Thời lượng giây", "Bắt buộc nền tảng", "Điều kiện", "Quyền sử dụng", "Trạng thái", "Nội dung"]);
  assets.addRow(["", "VID-START", "Video", "Bắt đầu", "x", "60", "Có", "", "", "Đã duyệt", "mô tả"]);
  for (const level of [1, 2, 3, 4, 5]) {
    const sheet = workbook.addWorksheet(`LEVEL_${level}`);
    sheet.addRow([]);
    sheet.addRow(["", ...QUESTION_HEADERS]);
    if (level === 1) {
      for (const row of questions) {
        sheet.addRow(["", ...row]);
      }
    }
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

describe("parseLearningWorkbook", () => {
  it("đọc đúng câu, học liệu và ma trận", async () => {
    const parsed = await parseLearningWorkbook(
      await build([
        questionRow("L1-ESG-001", {}),
        questionRow("L1-ESG-002", { "Đáp án đúng": "B|C" }),
        questionRow("L1-ERO-001", { "Cụm kiến thức": "Nền tảng", "Mã điều kiện học": "VID-START", "Nhóm năng lực": "Reporting & Action" }),
      ]),
    );

    const first = parsed.questions[0];
    expect(parsed.assets).toHaveLength(1);
    expect(parsed.questions).toHaveLength(3);
    expect(first?.answerKey).toEqual([3]);
    expect(parsed.questions[1]?.answerKey).toEqual([1, 2]);
    expect(parsed.questions[2]?.domain).toBe("reporting_action");
    expect(parsed.questions[2]?.cluster).toBe("platform");
    expect(parsed.config.matrix["1"]?.minutes).toBe(30);
    expect(parsed.config.mandatoryVideos).toEqual(["VID-START"]);
  });

  it("báo lỗi mã trùng, đáp án sai và mã học liệu không tồn tại", async () => {
    const parsed = await parseLearningWorkbook(
      await build([
        questionRow("L1-ESG-001", {}),
        questionRow("L1-ESG-001", { "Đáp án đúng": "E" }),
        questionRow("L1-ESG-003", { "Mã học liệu": "IMG-NONE" }),
        questionRow("L2-ESG-004", {}),
      ]),
    );
    const errors = parsed.issues.filter((issue) => issue.severity === "error").map((issue) => issue.message);

    expect(errors.some((message) => message.includes("bị trùng"))).toBe(true);
    expect(errors.some((message) => message.includes("Đáp án đúng"))).toBe(true);
    expect(errors.some((message) => message.includes("IMG-NONE"))).toBe(true);
    expect(errors.some((message) => message.includes("mã câu phải có dạng L1"))).toBe(true);
  });

  it("báo lỗi khi thiếu bảng ma trận đề thi", async () => {
    const parsed = await parseLearningWorkbook(await build([questionRow("L1-ESG-001", {})], false));

    expect(parsed.issues.some((issue) => issue.severity === "error" && issue.message.includes("ma trận"))).toBe(true);
  });

  it("trả lỗi rõ ràng khi file không phải xlsx", async () => {
    const parsed = await parseLearningWorkbook(Buffer.from("không phải excel"));

    expect(parsed.issues[0]?.severity).toBe("error");
    expect(parsed.questions).toEqual([]);
  });
});
