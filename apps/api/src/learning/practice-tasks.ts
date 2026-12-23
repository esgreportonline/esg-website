import { asc, eq, inArray } from "drizzle-orm";

import type { Database } from "../database/client.js";
import {
  learningPracticeCriteria,
  learningPracticeTasks,
  type LearningIndustry,
  type PracticeTask,
} from "../database/schema/index.js";

type Reader = Pick<Database, "select">;
type Writer = Pick<Database, "select" | "insert" | "delete" | "update">;

function compare(a: PracticeTask, b: PracticeTask): number {
  return a.level - b.level || a.code.localeCompare(b.code);
}

export async function loadPracticeTasksOf(
  executor: Reader,
  releaseIds: readonly string[],
): Promise<Map<string, PracticeTask[]>> {
  const result = new Map<string, PracticeTask[]>(
    releaseIds.map((id) => [id, []]),
  );
  if (releaseIds.length === 0) {
    return result;
  }
  const tasks = await executor
    .select()
    .from(learningPracticeTasks)
    .where(inArray(learningPracticeTasks.releaseId, [...releaseIds]))
    .orderBy(asc(learningPracticeTasks.position));
  if (tasks.length === 0) {
    return result;
  }
  const criteria = await executor
    .select()
    .from(learningPracticeCriteria)
    .where(
      inArray(
        learningPracticeCriteria.taskId,
        tasks.map((task) => task.id),
      ),
    )
    .orderBy(asc(learningPracticeCriteria.position));
  const byTask = new Map<string, PracticeTask["criteria"]>();
  for (const row of criteria) {
    const list = byTask.get(row.taskId) ?? [];
    list.push({
      code: row.code,
      title: row.title,
      weight: row.weight,
      required: row.required,
      description: row.description,
    });
    byTask.set(row.taskId, list);
  }
  for (const task of tasks) {
    result.get(task.releaseId)?.push({
      code: task.code,
      level: task.level,
      industry: task.industry,
      title: task.title,
      deliverables: task.deliverables,
      format: task.format,
      condition: task.condition,
      criteria: byTask.get(task.id) ?? [],
    });
  }
  return result;
}

export async function loadPracticeTasks(
  executor: Reader,
  releaseId: string,
): Promise<PracticeTask[]> {
  return (
    (await loadPracticeTasksOf(executor, [releaseId])).get(releaseId) ?? []
  );
}

export async function loadPracticeTask(
  executor: Reader,
  releaseId: string,
  level: number,
  industry: LearningIndustry,
): Promise<PracticeTask | null> {
  const tasks = await loadPracticeTasks(executor, releaseId);
  return (
    tasks.find((task) => task.level === level && task.industry === industry) ??
    null
  );
}

async function insertTask(
  executor: Writer,
  releaseId: string,
  task: PracticeTask,
  position: number,
): Promise<void> {
  const [row] = await executor
    .insert(learningPracticeTasks)
    .values({
      releaseId,
      code: task.code,
      level: task.level,
      industry: task.industry,
      title: task.title,
      deliverables: task.deliverables,
      format: task.format,
      condition: task.condition,
      position,
    })
    .returning({ id: learningPracticeTasks.id });
  if (row === undefined) {
    throw new Error("Không tạo được bài thực hành");
  }
  if (task.criteria.length > 0) {
    await executor.insert(learningPracticeCriteria).values(
      task.criteria.map((criterion, index) => ({
        taskId: row.id,
        code: criterion.code,
        title: criterion.title,
        weight: criterion.weight,
        required: criterion.required,
        description: criterion.description,
        position: index + 1,
      })),
    );
  }
}

export async function replacePracticeTasks(
  executor: Writer,
  releaseId: string,
  tasks: readonly PracticeTask[],
): Promise<void> {
  await executor
    .delete(learningPracticeTasks)
    .where(eq(learningPracticeTasks.releaseId, releaseId));
  const ordered = [...tasks].sort(compare);
  for (const [index, task] of ordered.entries()) {
    await insertTask(executor, releaseId, task, index + 1);
  }
}

export async function savePracticeTask(
  executor: Writer,
  releaseId: string,
  task: PracticeTask,
): Promise<void> {
  const current = await loadPracticeTasks(executor, releaseId);
  const next = current.some((item) => item.code === task.code)
    ? current.map((item) => (item.code === task.code ? task : item))
    : [...current, task];
  await replacePracticeTasks(executor, releaseId, next);
}

export async function removePracticeTask(
  executor: Writer,
  releaseId: string,
  code: string,
): Promise<void> {
  const current = await loadPracticeTasks(executor, releaseId);
  await replacePracticeTasks(
    executor,
    releaseId,
    current.filter((task) => task.code !== code),
  );
}
