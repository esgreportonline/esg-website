import { msg } from "@/features/locale";
import { getLocaleFromPathname } from "@/features/locale/lib/path";

export const API_BASE = "/api/v1";

const NETWORK_ERROR = msg("Không kết nối được. Vui lòng thử lại.");
const GENERIC_ERROR = msg("Có lỗi xảy ra. Vui lòng thử lại.");

const CODE_MESSAGES: Readonly<Record<string, string>> = {
  otp_invalid: msg("Mã chưa đúng. Vui lòng kiểm tra lại."),
  otp_expired: msg("Mã đã hết hạn. Vui lòng gửi mã mới."),
  otp_locked: msg("Bạn đã nhập sai quá nhiều lần. Vui lòng gửi mã mới."),
  otp_wait: msg("Bạn vừa yêu cầu mã. Vui lòng chờ một lát rồi gửi lại."),
  otp_hourly_limit: msg(
    "Email này đã yêu cầu mã quá nhiều lần. Vui lòng thử lại sau.",
  ),
  mail_unavailable: msg("Chưa gửi được mã xác nhận. Vui lòng thử lại sau."),
  rate_limited: msg("Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút."),
  unauthorized: msg("Bạn cần xác nhận email trước."),
  forbidden: msg("Không được phép liên kết báo cáo này."),
  owner_conflict: msg("Báo cáo này đã được liên kết với một email khác."),
  invalid_attach_token: msg("Không tìm thấy báo cáo cần liên kết."),
  invalid_claim_token: msg("Không tìm thấy báo cáo cần liên kết."),
  report_not_found: msg("Không tìm thấy báo cáo."),
  file_not_found: msg("Không tìm thấy file báo cáo."),
  not_found: msg("Không tìm thấy."),
  invalid_request: msg("Dữ liệu gửi lên không hợp lệ."),
  invalid_company: msg("Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại các mục được đánh dấu."),
  invalid_snapshot: msg("Dữ liệu của báo cáo này không đọc được."),
  invalid_file: msg("Định dạng file không hợp lệ."),
  invalid_image: msg("Chỉ nhận ảnh PNG, JPG hoặc WEBP."),
  file_too_large: msg("Ảnh quá lớn. Hãy chọn ít ảnh hơn hoặc ảnh nhẹ hơn."),
  payload_too_large: msg("Dữ liệu gửi lên quá lớn."),
  internal_error: msg("Có lỗi xảy ra. Vui lòng thử lại."),
};

export interface ApiErrorInit {
  readonly status: number;
  readonly code: string;
  readonly message: string;
  readonly retryAfter?: number | null;
  readonly triesLeft?: number | null;
  readonly fields?: Readonly<Record<string, string>>;
  readonly updatedAt?: string | null;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter: number | null;
  readonly triesLeft: number | null;
  readonly fields: Readonly<Record<string, string>>;
  readonly updatedAt: string | null;

  constructor(init: ApiErrorInit) {
    super(init.message);
    this.name = "ApiError";
    this.status = init.status;
    this.code = init.code;
    this.retryAfter = init.retryAfter ?? null;
    this.triesLeft = init.triesLeft ?? null;
    this.fields = init.fields ?? {};
    this.updatedAt = init.updatedAt ?? null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readNumber(source: Record<string, unknown>, key: string): number | null {
  const value = source[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readFields(source: Record<string, unknown>): Record<string, string> {
  const raw = source["fields"];
  const result: Record<string, string> = {};
  if (isRecord(raw)) {
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value === "string") {
        result[key] = value;
      }
    }
  }
  return result;
}

export function messageForCode(code: string, fallback: string = GENERIC_ERROR): string {
  return CODE_MESSAGES[code] ?? fallback;
}

export async function toApiError(response: Response): Promise<ApiError> {
  const payload: unknown = await response.json().catch(() => null);
  const error = isRecord(payload) && isRecord(payload["error"]) ? payload["error"] : null;
  const code = error !== null && typeof error["code"] === "string" ? error["code"] : "unknown";
  return new ApiError({
    status: response.status,
    code,
    message: messageForCode(code),
    retryAfter: error === null ? null : readNumber(error, "retryAfter"),
    triesLeft: error === null ? null : readNumber(error, "triesLeft"),
    fields: error === null ? {} : readFields(error),
    updatedAt:
      error !== null && typeof error["updatedAt"] === "string" ? error["updatedAt"] : null,
  });
}

export function networkError(): ApiError {
  return new ApiError({ status: 0, code: "network_error", message: NETWORK_ERROR });
}

function withContentLocale(path: string, init: RequestInit): RequestInit {
  if (typeof window === "undefined" || !path.startsWith("/learning")) {
    return init;
  }
  const locale = getLocaleFromPathname(window.location.pathname);
  if (locale === "vi") {
    return init;
  }
  const headers = new Headers(init.headers);
  headers.set("X-Content-Locale", locale);
  return { ...init, headers };
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: "same-origin",
      ...withContentLocale(path, init),
    });
  } catch {
    throw networkError();
  }
  if (!response.ok) {
    throw await toApiError(response);
  }
  return response;
}

export async function apiJson(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await apiFetch(path, init);
  if (response.status === 204) {
    return null;
  }
  return response.json().catch(() => null);
}

export function apiSend(
  path: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<unknown> {
  return apiJson(path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
}
