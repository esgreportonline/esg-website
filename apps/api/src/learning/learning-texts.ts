import type { PracticeTask } from "../database/schema/index.js";
import { uniqueTranslatable } from "../translation/hash.js";

export interface ReleaseTextSource {
  questions: readonly { prompt: string; topic: string; options: readonly string[] }[];
  assets: readonly { title: string; description: string }[];
  practiceTasks: readonly PracticeTask[];
  reviewComments?: readonly string[];
}

export function collectReleaseTexts(source: ReleaseTextSource): string[] {
  const texts: string[] = [];
  for (const question of source.questions) {
    texts.push(question.prompt, question.topic, ...question.options);
  }
  for (const asset of source.assets) {
    texts.push(asset.title, asset.description);
  }
  for (const task of source.practiceTasks) {
    texts.push(task.title, task.deliverables, task.format, task.condition);
    for (const criterion of task.criteria) {
      texts.push(criterion.title, criterion.description);
    }
  }
  texts.push(...(source.reviewComments ?? []));
  return uniqueTranslatable(texts.map((text) => text.trim()).filter((text) => text !== ""));
}

const STRING_KEYS: ReadonlySet<string> = new Set(["title", "description", "prompt", "topic", "deliverables", "condition", "comment"]);
const ARRAY_KEYS: ReadonlySet<string> = new Set(["options", "reviewTopics"]);

function isPlain(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function translatableKey(key: string, node: Record<string, unknown>): boolean {
  return STRING_KEYS.has(key) || (key === "format" && typeof node["deliverables"] === "string");
}

export function isTranslatableResponse(value: unknown): boolean {
  return Array.isArray(value) || isPlain(value);
}

export function collectResponseTexts(value: unknown, into: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectResponseTexts(item, into);
    }
  } else if (isPlain(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (typeof child === "string" && translatableKey(key, value)) {
        into.add(child.trim());
      } else if (Array.isArray(child) && ARRAY_KEYS.has(key)) {
        for (const item of child) {
          if (typeof item === "string") {
            into.add(item.trim());
          }
        }
      } else {
        collectResponseTexts(child, into);
      }
    }
  }
  return into;
}

function lookup(map: ReadonlyMap<string, string>, text: string): string {
  return map.get(text.trim()) ?? text;
}

export function applyResponseTexts(value: unknown, map: ReadonlyMap<string, string>): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => applyResponseTexts(item, map));
  }
  if (!isPlain(value)) {
    return value;
  }
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (typeof child === "string" && translatableKey(key, value)) {
      result[key] = lookup(map, child);
    } else if (Array.isArray(child) && ARRAY_KEYS.has(key)) {
      result[key] = child.map((item) => (typeof item === "string" ? lookup(map, item) : item));
    } else {
      result[key] = applyResponseTexts(child, map);
    }
  }
  return result;
}
