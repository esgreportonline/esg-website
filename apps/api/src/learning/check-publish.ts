import type { LearningConfig, LearningIndustry, PracticeTask } from "../database/schema/index.js";
import { REQUIRED_INDUSTRIES } from "./learning.constants.js";
import type { LearningIssue } from "./learning.types.js";

export interface PublishQuestion {
  code: string;
  level: number;
  industry: LearningIndustry;
  cluster: "esg" | "platform";
  domain: string | null;
  approval: string;
  assetCode: string | null;
  requiredAssetCode: string | null;
  requiredStudy: boolean;
}

export interface PublishAsset {
  code: string;
  kind: "image" | "video";
  approval: string;
  hasFile: boolean;
}

export interface PublishInput {
  questions: readonly PublishQuestion[];
  assets: readonly PublishAsset[];
  config: LearningConfig;
  practiceTasks: readonly PracticeTask[];
  allowPending: boolean;
}

export function requiredAssetCodes(
  config: LearningConfig,
  questions: readonly PublishQuestion[],
  level: number,
): string[] {
  const codes = new Set<string>(config.mandatoryVideos);
  for (const question of questions) {
    if (question.level !== level) {
      continue;
    }
    if (question.requiredAssetCode !== null) {
      codes.add(question.requiredAssetCode);
    }
    if (question.requiredStudy && question.assetCode !== null) {
      codes.add(question.assetCode);
    }
  }
  const rest = [...codes].filter((code) => !config.mandatoryVideos.includes(code)).sort();
  return [...config.mandatoryVideos, ...rest];
}

export function checkPublishable(input: PublishInput): LearningIssue[] {
  const { config, allowPending } = input;
  const issues: LearningIssue[] = [];
  const soft = allowPending ? "warning" : "error";
  const usable = (approval: string): boolean => allowPending || approval === "approved";
  const assets = new Map(input.assets.map((asset) => [asset.code, asset]));
  const add = (severity: LearningIssue["severity"], tab: string, message: string): void => {
    issues.push({ severity, tab, row: null, message });
  };

  for (const level of config.openLevels) {
    const tab = `LEVEL_${level}`;
    const matrix = config.matrix[String(level)];
    const own = input.questions.filter((question) => question.level === level && usable(question.approval));
    if (matrix === undefined) {
      add("error", tab, "Thiếu ma trận đề thi.");
      continue;
    }
    const general = own.filter((question) => question.industry === "general");
    const esg = general.filter((question) => question.cluster === "esg").length;
    const platform = general.filter((question) => question.cluster === "platform").length;
    const needEsg = level === 4 ? matrix.esg - 4 : matrix.esg;
    if (esg < needEsg || platform < matrix.platform) {
      add(
        "error",
        tab,
        `Chỉ có ${esg} câu ESG và ${platform} câu nền tảng ${allowPending ? "" : "đã duyệt "}dùng được; đề cần ${needEsg} và ${matrix.platform}.`,
      );
    } else if (esg === needEsg || platform === matrix.platform) {
      add("warning", tab, "Số câu vừa đủ cho một đề: thi lại sẽ gặp lại gần như cùng bộ câu.");
    }
    if (level === 4) {
      for (const industry of REQUIRED_INDUSTRIES) {
        const count = own.filter((question) => question.industry === industry && question.cluster === "esg").length;
        if (count < 4) {
          add("error", tab, `Ngành ${industry} chỉ có ${count}/4 câu ESG dùng được.`);
        }
      }
    }
    if (level >= 2) {
      const industries: readonly LearningIndustry[] = level === 4 ? REQUIRED_INDUSTRIES : ["general"];
      for (const industry of industries) {
        const task = input.practiceTasks.find((item) => item.level === level && item.industry === industry);
        if (task === undefined || task.criteria.length === 0) {
          add("error", tab, `Chưa có bài thực hành${level === 4 ? ` cho ngành ${industry}` : ""}; cấp này cần bài chấm thực hành trước khi cấp chứng nhận.`);
        }
      }
    }
    const withoutDomain = own.filter((question) => question.domain === null);
    if (withoutDomain.length > 0) {
      add(soft, tab, `${withoutDomain.length} câu chưa có nhóm năng lực (ví dụ ${withoutDomain[0]?.code ?? ""}).`);
    }
    for (const question of own) {
      for (const code of [question.assetCode, question.requiredAssetCode]) {
        if (code === null) {
          continue;
        }
        const asset = assets.get(code);
        if (asset === undefined || !asset.hasFile) {
          add("error", tab, `${question.code}: học liệu ${code} chưa có tệp.`);
        }
      }
    }
    for (const code of requiredAssetCodes(config, input.questions, level)) {
      const asset = assets.get(code);
      if (asset === undefined) {
        add("error", tab, `Học liệu bắt buộc ${code} không tồn tại.`);
      } else if (!asset.hasFile) {
        add("error", tab, `Học liệu bắt buộc ${code} chưa có tệp.`);
      } else if (!usable(asset.approval)) {
        add(soft, tab, `Học liệu bắt buộc ${code} chưa được duyệt.`);
      }
    }
  }
  const referenced = new Set<string>(config.mandatoryVideos);
  for (const question of input.questions) {
    for (const code of [question.assetCode, question.requiredAssetCode]) {
      if (code !== null) {
        referenced.add(code);
      }
    }
  }
  for (const asset of input.assets) {
    if (!referenced.has(asset.code)) {
      add("warning", "HOC_LIEU", `Học liệu ${asset.code} chưa được câu hỏi nào dùng nên học viên sẽ không thấy.`);
    }
  }
  return dedupe(issues);
}

function dedupe(issues: LearningIssue[]): LearningIssue[] {
  const seen = new Set<string>();
  return issues.filter((issue) => {
    const key = `${issue.severity}|${issue.tab}|${issue.message}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
