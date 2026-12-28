"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { EvidenceReview, EvidenceReviewStatus } from "@esg/shared";

import { getReportCode } from "@/features/company";
import type { EvidenceReviewState, EvidenceReviewsValue } from "@/features/evidence";

import {
  finishScreen,
  listEvidence,
  recheckEvidence,
  screenEvidence,
  startEvidenceReviews,
  startScreen,
} from "../services/evidence.service";
import type { ServerEvidence } from "../services/evidence.service";

const POLL_INTERVAL_MS = 2500;
const POLL_MAX_MS = 6 * 60 * 1000;
export const SETTLE_MAX_MS = 30 * 1000;
const SETTLE_INTERVAL_MS = 2000;
const PASS_INTERVAL_MS = 2000;
const PASS_STALL_MS = 120 * 1000;

const AWAITING: EvidenceReview = { status: "unchecked", reason: "awaiting_report" };

export interface EvidencePassProgress {
  readonly done: number;
  readonly total: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fileKey(questionCode: string, file: File): string {
  return `${questionCode}|${file.name}|${file.size}|${file.lastModified}`;
}

function needsPass(review: EvidenceReview): boolean {
  return (
    review.status === "unchecked" &&
    (review.reason === "awaiting_report" || review.reason === "ai_quota" || review.reason === "ai_error")
  );
}

export interface EvidenceReviewTracker {
  readonly value: EvidenceReviewsValue;
  readonly register: (file: File, questionCode: string) => void;
  readonly track: (file: File, item: ServerEvidence) => boolean;
  readonly release: (file: File) => string | null;
  readonly statusOf: (file: File) => EvidenceReviewStatus | null;
  readonly signature: () => string;
  readonly settle: (maxMs?: number) => Promise<void>;
  readonly pendingCount: () => number;
  readonly snapshotStates: () => ReadonlyArray<readonly [File, EvidenceReviewState]>;
  readonly restore: (states: ReadonlyArray<readonly [File, EvidenceReviewState]>) => void;
  readonly runPass: (onProgress: (progress: EvidencePassProgress) => void) => Promise<void>;
}

export function useEvidenceReviewTracker(): EvidenceReviewTracker {
  const statesRef = useRef(new Map<File, EvidenceReviewState>());
  const cacheRef = useRef(new Map<string, EvidenceReview>());
  const lastTrackedAt = useRef(0);
  const [snapshot, setSnapshot] = useState<ReadonlyMap<File, EvidenceReviewState>>(() => new Map());
  const refresh = useCallback(() => setSnapshot(new Map(statesRef.current)), []);

  const remember = useCallback((file: File, state: EvidenceReviewState) => {
    if (state.review.status === "valid" || state.review.status === "invalid") {
      cacheRef.current.set(fileKey(state.questionCode, file), state.review);
    }
  }, []);

  const register = useCallback(
    (file: File, questionCode: string) => {
      const cached = cacheRef.current.get(fileKey(questionCode, file));
      statesRef.current.set(file, {
        questionCode,
        serverId: null,
        review: cached ?? AWAITING,
        rechecking: false,
        included: false,
      });
      refresh();
    },
    [refresh],
  );

  const track = useCallback(
    (file: File, item: ServerEvidence): boolean => {
      if (!statesRef.current.has(file)) {
        return false;
      }
      lastTrackedAt.current = Date.now();
      const state: EvidenceReviewState = {
        questionCode: item.questionCode,
        serverId: item.id,
        review: item.review,
        rechecking: false,
        included: statesRef.current.get(file)?.included ?? false,
      };
      statesRef.current.set(file, state);
      remember(file, state);
      refresh();
      return true;
    },
    [refresh, remember],
  );

  const snapshotStates = useCallback(
    (): ReadonlyArray<readonly [File, EvidenceReviewState]> => [...statesRef.current.entries()],
    [],
  );

  const restore = useCallback(
    (states: ReadonlyArray<readonly [File, EvidenceReviewState]>) => {
      lastTrackedAt.current = Date.now();
      for (const [file, state] of states) {
        const next = { ...state, rechecking: false };
        statesRef.current.set(file, next);
        remember(file, next);
      }
      refresh();
    },
    [refresh, remember],
  );

  const release = useCallback(
    (file: File): string | null => {
      const state = statesRef.current.get(file);
      if (state === undefined) {
        return null;
      }
      statesRef.current.delete(file);
      refresh();
      return state.serverId;
    },
    [refresh],
  );

  const applyFresh = useCallback(
    (items: readonly ServerEvidence[]): boolean => {
      const byId = new Map(items.map((item) => [item.id, item]));
      let changed = false;
      for (const [file, state] of statesRef.current) {
        const fresh = state.serverId === null ? undefined : byId.get(state.serverId);
        if (
          fresh !== undefined &&
          (fresh.review.status !== state.review.status || fresh.review.reason !== state.review.reason)
        ) {
          const next = { ...state, review: fresh.review };
          statesRef.current.set(file, next);
          remember(file, next);
          changed = true;
        }
      }
      return changed;
    },
    [remember],
  );

  const screenOne = useCallback(
    async (file: File): Promise<void> => {
      const state = statesRef.current.get(file);
      if (state === undefined) {
        return;
      }
      const started = await startScreen(1);
      if (started.ticket === null) {
        statesRef.current.set(file, {
          ...state,
          review: { status: "unchecked", reason: started.reason ?? "ai_quota" },
        });
        return;
      }
      try {
        const review = await screenEvidence({ ticket: started.ticket, questionCode: state.questionCode, file });
        const next = { ...state, review };
        if (statesRef.current.has(file)) {
          statesRef.current.set(file, next);
          remember(file, next);
        }
      } finally {
        await finishScreen(started.ticket).catch(() => undefined);
      }
    },
    [remember],
  );

  const recheck = useCallback(
    (file: File) => {
      const state = statesRef.current.get(file);
      if (state === undefined || state.rechecking) {
        return;
      }
      lastTrackedAt.current = Date.now();
      statesRef.current.set(file, { ...state, rechecking: true });
      refresh();
      const run =
        state.serverId === null
          ? screenOne(file)
          : recheckEvidence(state.serverId).then((item) => {
              if (statesRef.current.has(file)) {
                const next = { ...state, review: item.review, rechecking: false };
                statesRef.current.set(file, next);
                remember(file, next);
              }
            });
      void run
        .catch(() => undefined)
        .finally(() => {
          const current = statesRef.current.get(file);
          if (current !== undefined) {
            statesRef.current.set(file, { ...current, rechecking: false });
          }
          refresh();
        });
    },
    [refresh, remember, screenOne],
  );

  const statusOf = useCallback((file: File): EvidenceReviewStatus | null => {
    const state = statesRef.current.get(file);
    if (state === undefined) {
      return null;
    }
    if (state.included && state.review.status === "invalid") {
      return "unchecked";
    }
    return state.review.status;
  }, []);

  const setIncluded = useCallback(
    (file: File, included: boolean) => {
      const state = statesRef.current.get(file);
      if (state === undefined || state.review.status !== "invalid" || state.review.reason === "admin_rejected") {
        return;
      }
      statesRef.current.set(file, { ...state, included });
      refresh();
    },
    [refresh],
  );

  const signature = useCallback(
    () =>
      [...statesRef.current.entries()]
        .map(
          ([file, state]) =>
            `${state.serverId ?? fileKey(state.questionCode, file)}:${state.review.status}${state.included ? "+" : ""}`,
        )
        .sort()
        .join("|"),
    [],
  );

  const pendingCount = useCallback(
    () => [...statesRef.current.values()].filter((state) => state.review.status === "pending").length,
    [],
  );

  const settle = useCallback(
    async (maxMs: number = SETTLE_MAX_MS): Promise<void> => {
      const deadline = Date.now() + maxMs;
      const hasOpen = () =>
        [...statesRef.current.values()].some((state) => state.review.status === "pending");
      while (hasOpen() && Date.now() < deadline) {
        const reportCode = getReportCode();
        if (reportCode !== null) {
          try {
            applyFresh(await listEvidence(reportCode));
            refresh();
          } catch {
            return;
          }
        }
        if (!hasOpen()) {
          return;
        }
        await sleep(SETTLE_INTERVAL_MS);
      }
    },
    [applyFresh, refresh],
  );

  const runPass = useCallback(
    async (onProgress: (progress: EvidencePassProgress) => void): Promise<void> => {
      const targets = [...statesRef.current.entries()].filter(([, state]) => needsPass(state.review));
      if (targets.length === 0) {
        return;
      }
      const total = targets.length;
      const targetFiles = targets.map(([file]) => file);
      const countDone = () =>
        targetFiles.filter((file) => {
          const state = statesRef.current.get(file);
          return state === undefined || (state.review.status !== "pending" && !needsPass(state.review));
        }).length;
      const report = () => {
        onProgress({ done: countDone(), total });
        refresh();
      };
      onProgress({ done: 0, total });

      const remote = targets.filter(([, state]) => state.serverId !== null);
      const local = targets.filter(([, state]) => state.serverId === null);
      lastTrackedAt.current = Date.now();

      const remotePass = async (): Promise<void> => {
        const reportCode = getReportCode();
        if (remote.length === 0 || reportCode === null) {
          return;
        }
        const started = await startEvidenceReviews(reportCode);
        applyFresh(await listEvidence(reportCode));
        report();
        if (!started.reserved) {
          return;
        }
        let lastDone = countDone();
        let lastProgressAt = Date.now();
        while (targetFiles.some((file) => statesRef.current.get(file)?.review.status === "pending")) {
          await sleep(PASS_INTERVAL_MS);
          applyFresh(await listEvidence(reportCode));
          const nowDone = countDone();
          if (nowDone !== lastDone) {
            lastDone = nowDone;
            lastProgressAt = Date.now();
          } else if (Date.now() - lastProgressAt > PASS_STALL_MS) {
            return;
          }
          report();
        }
      };

      const localPass = async (): Promise<void> => {
        if (local.length === 0) {
          return;
        }
        const started = await startScreen(local.length);
        if (started.ticket === null) {
          for (const [file, state] of local) {
            if (statesRef.current.has(file)) {
              statesRef.current.set(file, {
                ...state,
                review: { status: "unchecked", reason: started.reason ?? "ai_quota" },
              });
            }
          }
          report();
          return;
        }
        try {
          for (const [file, state] of local) {
            if (!statesRef.current.has(file)) {
              continue;
            }
            statesRef.current.set(file, { ...state, review: { status: "pending", reason: null } });
            refresh();
            let review: EvidenceReview;
            try {
              review = await screenEvidence({
                ticket: started.ticket,
                questionCode: state.questionCode,
                file,
              });
            } catch {
              review = { status: "unchecked", reason: "ai_error" };
            }
            if (statesRef.current.has(file)) {
              const next = { ...state, review };
              statesRef.current.set(file, next);
              remember(file, next);
            }
            report();
          }
        } finally {
          await finishScreen(started.ticket).catch(() => undefined);
        }
      };

      await Promise.allSettled([remotePass(), localPass()]);
      for (const [file, state] of statesRef.current) {
        if (state.review.status === "pending" && state.serverId === null) {
          statesRef.current.set(file, { ...state, review: { status: "unchecked", reason: "ai_error" } });
        }
      }
      report();
    },
    [applyFresh, refresh, remember],
  );

  const hasPending = useMemo(
    () => [...snapshot.values()].some((state) => state.review.status === "pending" && state.serverId !== null),
    [snapshot],
  );

  useEffect(() => {
    if (!hasPending) {
      return;
    }
    const timer = setInterval(() => {
      if (Date.now() - lastTrackedAt.current > POLL_MAX_MS) {
        clearInterval(timer);
        return;
      }
      const reportCode = getReportCode();
      if (reportCode === null) {
        return;
      }
      void listEvidence(reportCode)
        .then((items) => {
          if (applyFresh(items)) {
            refresh();
          }
        })
        .catch(() => undefined);
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [hasPending, refresh, applyFresh]);

  const value = useMemo<EvidenceReviewsValue>(
    () => ({
      get: (file) => snapshot.get(file) ?? null,
      recheck,
      setIncluded,
    }),
    [snapshot, recheck, setIncluded],
  );

  return { value, register, track, release, snapshotStates, restore, statusOf, signature, settle, pendingCount, runPass };
}
