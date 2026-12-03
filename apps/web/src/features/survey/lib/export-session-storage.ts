const EXPORT_SESSION_KEY = "esg-studio:export-session";
export const EXPORT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface StoredExportSession {
  readonly exportId: string;
  readonly attachToken: string;
  readonly expiresAt: number;
}

const listeners = new Set<() => void>();

export function subscribeExportSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parse(raw: string): StoredExportSession | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) {
      return null;
    }
    const { exportId, attachToken, expiresAt } = value;
    if (
      typeof exportId === "string" &&
      typeof attachToken === "string" &&
      typeof expiresAt === "number"
    ) {
      return { exportId, attachToken, expiresAt };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearExportSession(): void {
  try {
    window.localStorage.removeItem(EXPORT_SESSION_KEY);
  } catch {
    return;
  }
  notify();
}

export function saveExportSession(
  exportId: string,
  attachToken: string | null,
  now: number = Date.now(),
): void {
  if (attachToken === null) {
    clearExportSession();
    return;
  }
  const session: StoredExportSession = {
    exportId,
    attachToken,
    expiresAt: now + EXPORT_SESSION_TTL_MS,
  };
  try {
    window.localStorage.setItem(EXPORT_SESSION_KEY, JSON.stringify(session));
  } catch {
    return;
  }
  notify();
}

export function loadExportSession(now: number = Date.now()): StoredExportSession | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(EXPORT_SESSION_KEY);
  } catch {
    return null;
  }
  if (raw === null) {
    return null;
  }
  const session = parse(raw);
  if (session === null || session.expiresAt <= now) {
    clearExportSession();
    return null;
  }
  return session;
}
