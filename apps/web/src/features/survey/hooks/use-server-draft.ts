import { useCallback, useEffect, useRef, useState } from "react";
import type { DraftSnapshot } from "@esg/shared";

import { getClaimToken, getReportCode } from "@/features/company";
import { ApiError } from "@/lib/api-client";

import { getDraftRaw, parseDraft, saveDraft, subscribeDraft } from "../lib/draft-storage";
import {
  DraftConflictError,
  fetchServerDraft,
  putServerDraft,
} from "../services/draft.service";
import type { ServerDraft } from "../services/draft.service";

const PUSH_DELAY_MS = 1500;

export type ServerDraftStatus = "off" | "syncing" | "synced" | "error";

export interface ServerDraftState {
  readonly status: ServerDraftStatus;
  readonly syncedAt: string | null;
  readonly remote: ServerDraft | null;
  readonly useRemote: () => void;
  readonly keepLocal: () => void;
}

function ownedReportCode(): string | null {
  return getClaimToken() === null ? getReportCode() : null;
}

function isNewer(local: DraftSnapshot | null, remote: ServerDraft): boolean {
  return local === null || remote.snapshot.savedAt > local.savedAt;
}

export function useServerDraft(enabled: boolean): ServerDraftState {
  const [status, setStatus] = useState<ServerDraftStatus>("off");
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [remote, setRemote] = useState<ServerDraft | null>(null);
  const baseRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blockedRef = useRef(false);

  const push = useCallback(async (overwrite: boolean) => {
    const local = parseDraft(getDraftRaw());
    if (local === null) {
      return;
    }
    setStatus("syncing");
    try {
      const updatedAt = await putServerDraft({
        reportCode: ownedReportCode(),
        snapshot: local,
        baseUpdatedAt: baseRef.current,
        overwrite,
      });
      baseRef.current = updatedAt;
      blockedRef.current = false;
      setSyncedAt(updatedAt);
      setStatus("synced");
    } catch (error) {
      if (error instanceof DraftConflictError) {
        blockedRef.current = true;
        try {
          setRemote(await fetchServerDraft(ownedReportCode()));
        } catch {
          setRemote(null);
        }
        setStatus("error");
        return;
      }
      setStatus(error instanceof ApiError && error.status === 401 ? "off" : "error");
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let active = true;
    void fetchServerDraft(ownedReportCode())
      .then((server) => {
        if (!active) {
          return;
        }
        const local = parseDraft(getDraftRaw());
        if (server === null) {
          baseRef.current = null;
          void push(false);
          return;
        }
        baseRef.current = server.updatedAt;
        setSyncedAt(server.updatedAt);
        if (local !== null && JSON.stringify(local) !== JSON.stringify(server.snapshot)) {
          if (isNewer(local, server)) {
            blockedRef.current = true;
            setRemote(server);
            setStatus("error");
            return;
          }
          void push(false);
          return;
        }
        setStatus("synced");
      })
      .catch(() => {
        if (active) {
          setStatus("error");
        }
      });
    return () => {
      active = false;
    };
  }, [enabled, push]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    return subscribeDraft(() => {
      if (blockedRef.current) {
        return;
      }
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        void push(false);
      }, PUSH_DELAY_MS);
    });
  }, [enabled, push]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    },
    [],
  );

  const useRemote = useCallback(() => {
    if (remote === null) {
      return;
    }
    const { company, answers, activeGroupId } = remote.snapshot;
    saveDraft({ company, answers, activeGroupId });
    window.location.reload();
  }, [remote]);

  const keepLocal = useCallback(() => {
    setRemote(null);
    blockedRef.current = false;
    void push(true);
  }, [push]);

  return {
    status: enabled ? status : "off",
    syncedAt,
    remote: enabled ? remote : null,
    useRemote,
    keepLocal,
  };
}
