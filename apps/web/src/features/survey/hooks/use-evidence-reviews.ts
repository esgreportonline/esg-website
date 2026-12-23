"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getReportCode } from "@/features/company";
import type { EvidenceReviewState, EvidenceReviewsValue } from "@/features/evidence";

import { listEvidence, recheckEvidence } from "../services/evidence.service";
import type { ServerEvidence } from "../services/evidence.service";

const POLL_INTERVAL_MS = 2500;
const POLL_MAX_MS = 6 * 60 * 1000;

export interface EvidenceReviewTracker {
  readonly value: EvidenceReviewsValue;
  readonly track: (file: File, item: ServerEvidence) => void;
  readonly release: (file: File) => string | null;
}

export function useEvidenceReviewTracker(): EvidenceReviewTracker {
  const statesRef = useRef(new Map<File, EvidenceReviewState>());
  const lastTrackedAt = useRef(0);
  const [snapshot, setSnapshot] = useState<ReadonlyMap<File, EvidenceReviewState>>(() => new Map());
  const refresh = useCallback(() => setSnapshot(new Map(statesRef.current)), []);

  const track = useCallback(
    (file: File, item: ServerEvidence) => {
      lastTrackedAt.current = Date.now();
      statesRef.current.set(file, { serverId: item.id, review: item.review, rechecking: false });
      refresh();
    },
    [refresh],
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

  const recheck = useCallback(
    (file: File) => {
      const state = statesRef.current.get(file);
      if (state === undefined || state.rechecking) {
        return;
      }
      lastTrackedAt.current = Date.now();
      statesRef.current.set(file, { ...state, rechecking: true });
      refresh();
      void recheckEvidence(state.serverId)
        .then((item) => {
          if (statesRef.current.has(file)) {
            statesRef.current.set(file, { serverId: item.id, review: item.review, rechecking: false });
          }
        })
        .catch(() => {
          const current = statesRef.current.get(file);
          if (current !== undefined) {
            statesRef.current.set(file, { ...current, rechecking: false });
          }
        })
        .finally(refresh);
    },
    [refresh],
  );

  const hasPending = useMemo(
    () => [...snapshot.values()].some((state) => state.review.status === "pending"),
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
          const byId = new Map(items.map((item) => [item.id, item]));
          let changed = false;
          for (const [file, state] of statesRef.current) {
            const fresh = byId.get(state.serverId);
            if (
              fresh !== undefined &&
              (fresh.review.status !== state.review.status || fresh.review.reason !== state.review.reason)
            ) {
              statesRef.current.set(file, { ...state, review: fresh.review });
              changed = true;
            }
          }
          if (changed) {
            refresh();
          }
        })
        .catch(() => undefined);
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [hasPending, refresh]);

  const value = useMemo<EvidenceReviewsValue>(
    () => ({
      get: (file) => snapshot.get(file) ?? null,
      recheck,
    }),
    [snapshot, recheck],
  );

  return { value, track, release };
}
