import "server-only";

import { getServerEnv } from "./env";

const FETCH_TIMEOUT_MS = 15_000;

export class ServerApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ServerApiError";
    this.status = status;
  }
}

export async function serverApiJson(
  path: string,
  revalidateSeconds: number,
): Promise<unknown> {
  const base = getServerEnv().API_INTERNAL_URL.replace(/\/+$/, "");
  const response = await fetch(`${base}/api/v1${path}`, {
    next: { revalidate: revalidateSeconds },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new ServerApiError(`API ${path} trả về mã ${response.status}`, response.status);
  }
  return response.json();
}
