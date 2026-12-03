import { ApiError, apiFetch, messageForCode } from "@/lib/api-client";

import { COMPANY_FIELDS } from "../constants";
import type { CompanyField, CompanyFormValues } from "../constants";
import {
  getClaimToken,
  getReportCode,
  saveReportSession,
} from "../lib/report-code-storage";

export class SaveCompanyError extends Error {
  readonly fields: Partial<Record<CompanyField, string>>;

  constructor(
    message: string,
    fields: Partial<Record<CompanyField, string>> = {},
  ) {
    super(message);
    this.name = "SaveCompanyError";
    this.fields = fields;
  }
}

interface SaveCompanyInput {
  values: CompanyFormValues;
  logo: File | null;
}

interface SaveCompanyResult {
  reportCode: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function pickFields(
  source: Readonly<Record<string, string>>,
): Partial<Record<CompanyField, string>> {
  const fields: Partial<Record<CompanyField, string>> = {};
  for (const field of COMPANY_FIELDS) {
    const message = source[field];
    if (message !== undefined) {
      fields[field] = message;
    }
  }
  return fields;
}

async function post(
  values: CompanyFormValues,
  logo: File | null,
  reportCode: string | null,
  claimToken: string | null,
): Promise<{ reportCode: string; claimToken: string | null }> {
  const body = new FormData();
  for (const field of COMPANY_FIELDS) {
    body.append(field, values[field]);
  }
  if (reportCode !== null) {
    body.append("reportCode", reportCode);
    if (claimToken !== null) {
      body.append("claimToken", claimToken);
    }
  }
  if (logo !== null) {
    body.append("logo", logo);
  }
  const response = await apiFetch("/companies", { method: "POST", body });
  const payload: unknown = await response.json().catch(() => null);
  const code = isRecord(payload) ? payload["reportCode"] : null;
  const claim = isRecord(payload) ? payload["claimToken"] : null;
  if (typeof code !== "string") {
    throw new ApiError({
      status: response.status,
      code: "internal_error",
      message: messageForCode("internal_error"),
    });
  }
  return { reportCode: code, claimToken: typeof claim === "string" ? claim : null };
}

export async function saveCompany({
  values,
  logo,
}: SaveCompanyInput): Promise<SaveCompanyResult> {
  const storedCode = getReportCode();
  const storedClaim = getClaimToken();
  try {
    let saved: { reportCode: string; claimToken: string | null };
    try {
      saved = await post(values, logo, storedCode, storedClaim);
    } catch (error) {
      if (
        storedCode !== null &&
        error instanceof ApiError &&
        error.code === "invalid_claim_token"
      ) {
        saved = await post(values, logo, null, null);
      } else {
        throw error;
      }
    }
    saveReportSession(saved.reportCode, saved.claimToken);
    return { reportCode: saved.reportCode };
  } catch (error) {
    if (error instanceof ApiError) {
      throw new SaveCompanyError(error.message, pickFields(error.fields));
    }
    throw error;
  }
}
