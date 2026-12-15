import {
  PROGRESS_MAX_CREDIT_SECONDS,
  PROGRESS_TOLERANCE_SECONDS,
  VIDEO_END_TOLERANCE_SECONDS,
} from "./learning.constants.js";

export type Interval = readonly [number, number];

export interface PlayedSegment {
  readonly start: number;
  readonly end: number;
  readonly rate: number;
}

const MERGE_GAP = 0.05;

export function mergeIntervals(list: readonly Interval[]): Interval[] {
  const sorted = list
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end) && end > start)
    .map(([start, end]): Interval => [start, end])
    .sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1];
    if (last !== undefined && start <= last[1] + MERGE_GAP) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

export function intervalsLength(list: readonly Interval[]): number {
  return list.reduce((total, [start, end]) => total + (end - start), 0);
}

export function creditBudget(lastEventAt: Date | null, now: Date): number {
  if (lastEventAt === null) {
    return 0;
  }
  const elapsed = (now.getTime() - lastEventAt.getTime()) / 1000;
  if (elapsed < 0) {
    return 0;
  }
  return Math.min(elapsed + PROGRESS_TOLERANCE_SECONDS, PROGRESS_MAX_CREDIT_SECONDS);
}

export interface VideoCredit {
  readonly intervals: Interval[];
  readonly credited: number;
  readonly rejected: number;
}

export function creditVideo(
  existing: readonly Interval[],
  segments: readonly PlayedSegment[],
  duration: number,
  maxSpeed: number,
  budget: number,
): VideoCredit {
  let remaining = budget;
  let credited = 0;
  let rejected = 0;
  const accepted: Interval[] = [];
  for (const segment of segments) {
    const start = Math.max(0, segment.start);
    const end = Math.min(duration, segment.end);
    const valid =
      Number.isFinite(segment.start) &&
      Number.isFinite(segment.end) &&
      Number.isFinite(segment.rate) &&
      end > start &&
      segment.rate > 0 &&
      segment.rate <= maxSpeed + 0.01;
    if (!valid) {
      rejected += 1;
      continue;
    }
    if (remaining <= 0) {
      rejected += 1;
      continue;
    }
    const length = Math.min(end - start, remaining);
    accepted.push([start, start + length]);
    remaining -= length;
    credited += length;
  }
  return { intervals: mergeIntervals([...existing, ...accepted]), credited, rejected };
}

export function creditActive(requested: number, budget: number): number {
  if (!Number.isFinite(requested) || requested <= 0) {
    return 0;
  }
  return Math.min(requested, budget);
}

export function videoCompleted(coverage: number, duration: number, ratio: number): boolean {
  if (duration <= 0) {
    return false;
  }
  return coverage >= duration * ratio - VIDEO_END_TOLERANCE_SECONDS;
}

export function readCompleted(activeSeconds: number, required: number): boolean {
  return activeSeconds >= required;
}
