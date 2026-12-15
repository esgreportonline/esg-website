import type {
  AttemptItemResult,
  AttemptResult,
  DomainTally,
  ExamItem,
  LearningConfig,
  LearningDomain,
  LearningIndustry,
  LearningMatrixRow,
} from "../database/schema/index.js";

export type Rng = () => number;

export interface ExamQuestion {
  code: string;
  cluster: "esg" | "platform";
  industry: LearningIndustry;
  domain: LearningDomain | null;
  points: number;
  optionCount: number;
  answerKey: number[];
}

export const GRADE_LABELS = ["Not yet passed", "Developing", "Proficient", "Distinction"] as const;
export type GradeLabel = (typeof GRADE_LABELS)[number];

export const INDUSTRY_QUESTIONS_PER_EXAM = 4;

export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(rng() * (index + 1));
    const held = result[index];
    const swap = result[other];
    if (held !== undefined && swap !== undefined) {
      result[index] = swap;
      result[other] = held;
    }
  }
  return result;
}

function pick(
  candidates: readonly ExamQuestion[],
  count: number,
  seenRank: ReadonlyMap<string, number>,
  rng: Rng,
): ExamQuestion[] | null {
  if (candidates.length < count) {
    return null;
  }
  const rank = (question: ExamQuestion): number => seenRank.get(question.code) ?? -1;
  return shuffled(candidates, rng)
    .sort((left, right) => rank(left) - rank(right))
    .slice(0, count);
}

export interface BuildExamInput {
  level: number;
  industry: LearningIndustry;
  matrix: LearningMatrixRow;
  pool: readonly ExamQuestion[];
  seenCodes: readonly string[];
  rng: Rng;
}

export function buildExam(input: BuildExamInput): ExamItem[] | null {
  const { level, industry, matrix, pool, rng } = input;
  const seenRank = new Map(input.seenCodes.map((code, index) => [code, index] as const));
  const general = pool.filter((question) => question.industry === "general");
  const industrial = pool.filter((question) => question.industry === industry && industry !== "general");
  const industryCount = level === 4 ? INDUSTRY_QUESTIONS_PER_EXAM : 0;
  const esg = pick(
    general.filter((question) => question.cluster === "esg"),
    matrix.esg - industryCount,
    seenRank,
    rng,
  );
  const platform = pick(
    general.filter((question) => question.cluster === "platform"),
    matrix.platform,
    seenRank,
    rng,
  );
  const specific =
    industryCount === 0
      ? []
      : pick(
          industrial.filter((question) => question.cluster === "esg"),
          industryCount,
          seenRank,
          rng,
        );
  if (esg === null || platform === null || specific === null) {
    return null;
  }
  return shuffled([...esg, ...specific, ...platform], rng).map((question) => ({
    code: question.code,
    order: shuffled(
      Array.from({ length: question.optionCount }, (_, index) => index),
      rng,
    ),
  }));
}

export function normalizeSelection(selected: readonly number[], optionCount: number): number[] {
  return [...new Set(selected.filter((value) => Number.isInteger(value) && value >= 0 && value < optionCount))].sort(
    (left, right) => left - right,
  );
}

export function displayToOriginal(item: ExamItem, selected: readonly number[]): number[] {
  const mapped: number[] = [];
  for (const index of selected) {
    const original = item.order[index];
    if (original !== undefined) {
      mapped.push(original);
    }
  }
  return normalizeSelection(mapped, item.order.length);
}

export function originalToDisplay(item: ExamItem, selected: readonly number[]): number[] {
  const mapped: number[] = [];
  for (const original of selected) {
    const index = item.order.indexOf(original);
    if (index >= 0) {
      mapped.push(index);
    }
  }
  return normalizeSelection(mapped, item.order.length);
}

export function gradeLabel(total: number): GradeLabel {
  if (total >= 90) {
    return "Distinction";
  }
  if (total >= 80) {
    return "Proficient";
  }
  if (total >= 60) {
    return "Developing";
  }
  return "Not yet passed";
}

function sameSet(left: readonly number[], right: readonly number[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export function gradeAttempt(
  items: readonly ExamItem[],
  questions: ReadonlyMap<string, ExamQuestion>,
  answers: Readonly<Record<string, number[]>>,
  config: Pick<LearningConfig, "overallPassRate" | "platformPassRate" | "platformScoreShare">,
): AttemptResult {
  const earned = { esg: 0, platform: 0 };
  const max = { esg: 0, platform: 0 };
  const domains: Partial<Record<LearningDomain, DomainTally>> = {};
  const results: AttemptItemResult[] = [];
  for (const item of items) {
    const question = questions.get(item.code);
    if (question === undefined) {
      continue;
    }
    const selected = normalizeSelection(answers[item.code] ?? [], question.optionCount);
    const key = normalizeSelection(question.answerKey, question.optionCount);
    const gained = key.length > 0 && sameSet(selected, key) ? question.points : 0;
    earned[question.cluster] += gained;
    max[question.cluster] += question.points;
    if (question.domain !== null) {
      const tally = domains[question.domain] ?? { earned: 0, max: 0 };
      tally.earned += gained;
      tally.max += question.points;
      domains[question.domain] = tally;
    }
    results.push({ code: item.code, earned: gained, max: question.points });
  }
  const scoreEsg = max.esg > 0 ? (earned.esg / max.esg) * 100 : 0;
  const scorePlatform = max.platform > 0 ? (earned.platform / max.platform) * 100 : 0;
  const share = config.platformScoreShare;
  const scoreTotal = (1 - share) * scoreEsg + share * scorePlatform;
  return {
    scoreEsg,
    scorePlatform,
    scoreTotal,
    passedTheory: scoreTotal >= config.overallPassRate * 100 && scorePlatform >= config.platformPassRate * 100,
    grade: gradeLabel(scoreTotal),
    domains,
    items: results,
  };
}

export function formatCredentialId(level: number, year: number, sequence: number): string {
  return `ERO-L${level}-${year}-${String(sequence).padStart(6, "0")}`;
}

export const CREDENTIAL_ID_PATTERN = /^ERO-L[1-5]-\d{4}-\d{6}$/;

export function requiresPractice(level: number): boolean {
  return level >= 2;
}
