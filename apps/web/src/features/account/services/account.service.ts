import { ApiError, apiJson, apiSend, networkError } from "@/lib/api-client";

export class AccountError extends Error {
  readonly status: number;
  readonly retryAfter: number | null;
  readonly triesLeft: number | null;

  constructor(
    message: string,
    status: number,
    retryAfter: number | null = null,
    triesLeft: number | null = null,
  ) {
    super(message);
    this.name = "AccountError";
    this.status = status;
    this.retryAfter = retryAfter;
    this.triesLeft = triesLeft;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readNumber(source: Record<string, unknown>, key: string): number | null {
  const value = source[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toAccountError(error: unknown): AccountError {
  if (error instanceof ApiError) {
    return new AccountError(error.message, error.status, error.retryAfter, error.triesLeft);
  }
  throw error;
}

async function call(task: () => Promise<unknown>): Promise<unknown> {
  try {
    return await task();
  } catch (error) {
    throw toAccountError(error);
  }
}

export async function fetchSessionEmail(): Promise<string | null> {
  try {
    const payload = await apiJson("/auth/me", { cache: "no-store" });
    const email = isRecord(payload) ? payload["email"] : null;
    return typeof email === "string" ? email : null;
  } catch {
    return null;
  }
}

export async function requestEmailCode(input: {
  email: string;
  locale: string;
}): Promise<{ resendAfter: number }> {
  const payload = await call(() => apiSend("/auth/email/request", "POST", input));
  const resendAfter = isRecord(payload) ? readNumber(payload, "resendAfter") : null;
  return { resendAfter: resendAfter ?? 60 };
}

export async function verifyEmailCode(input: {
  email: string;
  code: string;
}): Promise<string> {
  const payload = await call(() => apiSend("/auth/email/verify", "POST", input));
  const email = isRecord(payload) ? payload["email"] : null;
  if (typeof email !== "string") {
    throw new AccountError(networkError().message, 0);
  }
  return email;
}

export async function logoutEmail(): Promise<void> {
  await call(() => apiSend("/auth/logout", "POST"));
}
