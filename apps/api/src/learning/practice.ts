import type {
  LearningConfig,
  LearningIndustry,
  PracticeCriterion,
  PracticeCriterionScore,
  PracticeTask,
} from "../database/schema/index.js";
import { PRACTICE_MAX_SCORE, PRACTICE_PASS_SCORE, PRACTICE_REQUIRED_MIN } from "./learning.constants.js";

export function taskFor(config: LearningConfig, level: number, industry: LearningIndustry): PracticeTask | null {
  const tasks = config.practiceTasks ?? [];
  return tasks.find((task) => task.level === level && task.industry === industry) ?? null;
}

export interface PracticeScoring {
  percent: number;
  requiredMet: boolean;
  passes: boolean;
}

export function scorePractice(rows: readonly PracticeCriterionScore[]): PracticeScoring {
  const totalWeight = rows.reduce((sum, row) => sum + row.weight, 0);
  const earned = rows.reduce((sum, row) => sum + (row.weight * row.score) / PRACTICE_MAX_SCORE, 0);
  const percent = totalWeight <= 0 ? 0 : Math.round(((earned * 100) / totalWeight) * 1000) / 1000;
  const requiredMet = rows.every((row) => !row.required || row.score >= PRACTICE_REQUIRED_MIN);
  return { percent, requiredMet, passes: percent >= PRACTICE_PASS_SCORE && requiredMet };
}

export interface ScoreInput {
  code: string;
  score: number;
  comment?: string | undefined;
}

export function buildScores(
  criteria: readonly PracticeCriterion[],
  input: readonly ScoreInput[],
): PracticeCriterionScore[] | null {
  if (input.length !== criteria.length) {
    return null;
  }
  const byCode = new Map<string, ScoreInput>();
  for (const item of input) {
    if (byCode.has(item.code)) {
      return null;
    }
    byCode.set(item.code, item);
  }
  const rows: PracticeCriterionScore[] = [];
  for (const criterion of criteria) {
    const item = byCode.get(criterion.code);
    if (item === undefined || !Number.isInteger(item.score) || item.score < 0 || item.score > PRACTICE_MAX_SCORE) {
      return null;
    }
    rows.push({
      code: criterion.code,
      title: criterion.title,
      weight: criterion.weight,
      required: criterion.required,
      score: item.score,
      comment: (item.comment ?? "").trim(),
    });
  }
  return rows;
}

export function normalizeLinks(links: readonly string[]): string[] | null {
  const result: string[] = [];
  for (const raw of links) {
    const text = raw.trim();
    if (text === "") {
      continue;
    }
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" || url.username !== "" || url.password !== "") {
      return null;
    }
    result.push(url.toString());
  }
  return [...new Set(result)];
}
