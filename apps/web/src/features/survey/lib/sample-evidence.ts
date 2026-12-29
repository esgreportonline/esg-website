import { getAnswerFields } from "@esg/shared";
import type { Question } from "@esg/shared";

import type { SampleAnswer } from "./sample-fill";

export type SampleEvidenceKind = "relevant" | "unrelated" | "blank";

export interface SampleEvidencePlan {
  readonly questionId: string;
  readonly questionText: string;
  readonly kind: SampleEvidenceKind;
}

const KINDS: readonly SampleEvidenceKind[] = [
  "relevant",
  "unrelated",
  "blank",
  "relevant",
];

export function planSampleEvidence(
  questions: readonly Question[],
  answers: readonly SampleAnswer[],
): SampleEvidencePlan[] {
  const byId = new Map(answers.map((answer) => [answer.questionId, answer]));
  const plans: SampleEvidencePlan[] = [];
  for (const question of questions) {
    if (plans.length >= KINDS.length) {
      break;
    }
    const answer = byId.get(question.id);
    if (answer === undefined) {
      continue;
    }
    if (!getAnswerFields(question.inputType, answer.value).evidence) {
      continue;
    }
    plans.push({
      questionId: question.id,
      questionText: question.text,
      kind: KINDS[plans.length] ?? "relevant",
    });
  }
  return plans;
}

const WIDTH = 900;
const HEIGHT = 640;

function wrap(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line === "" ? word : `${line} ${word}`;
    if (line !== "" && context.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line !== "") {
    lines.push(line);
  }
  return lines;
}

function draw(plan: SampleEvidencePlan, context: CanvasRenderingContext2D) {
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  if (plan.kind === "blank") {
    return;
  }
  context.fillStyle = "#111111";
  let y = 70;
  const write = (text: string, font: string, gap: number) => {
    context.font = font;
    for (const line of wrap(context, text, WIDTH - 120)) {
      context.fillText(line, 60, y);
      y += gap;
    }
  };
  if (plan.kind === "relevant") {
    write("CÔNG TY TNHH XANH VIỆT", "bold 26px sans-serif", 40);
    write("Số: 12/QĐ-XV", "20px sans-serif", 32);
    write("TP. Hồ Chí Minh, ngày 02 tháng 01 năm 2026", "italic 20px sans-serif", 36);
    write("QUYẾT ĐỊNH BAN HÀNH QUY ĐỊNH NỘI BỘ", "bold 22px sans-serif", 36);
    y += 6;
    write(
      `Về nội dung: ${plan.questionText}`,
      "20px sans-serif",
      32,
    );
    y += 6;
    write(
      "Giám đốc vận hành được phân công chịu trách nhiệm thực hiện, theo dõi và lưu hồ sơ nội dung nêu trên, báo cáo kết quả hằng quý cho Ban giám đốc. Quy định có hiệu lực từ ngày 01/01/2026 và hồ sơ được lưu tại phòng Hành chính.",
      "20px sans-serif",
      32,
    );
    y += 14;
    write("Giám đốc (ký, đóng dấu)", "italic 20px sans-serif", 32);
    write("Nguyễn Văn An", "bold 20px sans-serif", 32);
    return;
  }
  write("HÓA ĐƠN QUÁN CÀ PHÊ GÓC PHỐ", "bold 26px sans-serif", 40);
  y += 10;
  write("Cà phê sữa đá x2 ........ 50.000", "20px sans-serif", 32);
  write("Bánh mì que x1 ........ 15.000", "20px sans-serif", 32);
  write("Tổng cộng ........ 65.000 đ", "bold 20px sans-serif", 32);
  write("Cảm ơn quý khách, hẹn gặp lại!", "italic 20px sans-serif", 32);
}

export function renderSampleEvidence(
  plan: SampleEvidencePlan,
  index: number,
): Promise<File | null> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (context === null) {
    return Promise.resolve(null);
  }
  draw(plan, context);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(
        blob === null
          ? null
          : new File([blob], `minh-chung-mau-${plan.kind}-${index + 1}.png`, {
              type: "image/png",
            }),
      );
    }, "image/png");
  });
}
