import { getAnswerChoices, getAnswerFields } from "@esg/shared";
import type { Question } from "@esg/shared";

import type { CompanyFormValues } from "@/features/company";

export interface SampleAnswer {
  readonly questionId: string;
  readonly value: string;
  readonly number: string;
  readonly description: string;
}

const SAMPLE_COMPANY: Partial<CompanyFormValues> = {
  name: "Công ty TNHH Mẫu Xanh",
  taxCode: "0312345678",
  industry: "manufacturing",
  headcount: "50-199",
  address: "12 Đường số 1, KCN Mẫu, Thủ Đức, TP. Hồ Chí Minh",
  reportPeriod: "full_year",
  reportScope: "Toàn bộ hoạt động của công ty tại Việt Nam",
  contactName: "Nguyễn Văn Mẫu",
  email: "mau@example.com",
  phone: "0900000000",
  activities: "Gia công và lắp ráp linh kiện cơ khí",
  countries: "Việt Nam",
  sites: "Nhà máy chính | 12 Đường số 1, Thủ Đức | 120",
  capabilities: "machinery",
  hasEmployees: "yes",
  hasContractors: "no",
  confirmingRole: "Giám đốc vận hành",
};

const PREFERRED_VALUES: Readonly<Record<string, readonly string[]>> = {
  PRACTICE: ["yes", "partial", "no"],
  INCIDENT: ["no"],
  PRESENCE: ["yes", "no"],
  NUMBER: ["known"],
  INTEGER: ["known"],
  FUEL_TABLE: ["known"],
  WORKFORCE_TABLE: ["known"],
  TEXT: ["provided"],
};

const SAMPLE_NUMBERS: readonly string[] = ["12", "150", "35", "40", "8"];

const SAMPLE_CONTENT: Readonly<Record<string, string>> = {
  FUEL_TABLE: "Điện | 12000 | kWh\nDầu diesel | 800 | lít",
  WORKFORCE_TABLE: "Nam | 70\nNữ | 50",
  TEXT: "Nội dung mẫu dùng để kiểm thử báo cáo.",
  INCIDENT: "Một sự cố nhỏ đã được xử lý và ghi nhận trong kỳ.",
};

export function createSampleCompany(
  base: CompanyFormValues,
  reportYear: string,
): CompanyFormValues {
  return { ...base, ...SAMPLE_COMPANY, reportYear };
}

export function createSampleAnswers(
  questions: readonly Question[],
): SampleAnswer[] {
  return questions.map((question, index) => {
    const allowed = getAnswerChoices(question.inputType).map(
      (choice) => choice.value,
    );
    const preferred = (PREFERRED_VALUES[question.inputType] ?? []).filter(
      (value) => allowed.includes(value),
    );
    const pool = preferred.length > 0 ? preferred : allowed;
    const value = pool[index % pool.length] ?? "";
    const fields = getAnswerFields(question.inputType, value);
    const number = fields.numberInput
      ? (SAMPLE_NUMBERS[index % SAMPLE_NUMBERS.length] ?? "1")
      : "";
    const description = fields.detailRequired
      ? (SAMPLE_CONTENT[question.inputType] ?? "Ghi chú mẫu cho mục này.")
      : "";
    return { questionId: question.id, value, number, description };
  });
}
