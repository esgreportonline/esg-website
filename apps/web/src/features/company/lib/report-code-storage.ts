const REPORT_CODE_STORAGE_KEY = "esg-studio:report-code";
const CLAIM_TOKEN_STORAGE_KEY = "esg-studio:claim-token";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    return;
  }
}

export function getReportCode(): string | null {
  return read(REPORT_CODE_STORAGE_KEY);
}

export function getClaimToken(): string | null {
  return read(CLAIM_TOKEN_STORAGE_KEY);
}

export function saveReportSession(reportCode: string, claimToken: string | null): void {
  write(REPORT_CODE_STORAGE_KEY, reportCode);
  write(CLAIM_TOKEN_STORAGE_KEY, claimToken);
}

export function saveReportCode(code: string): void {
  saveReportSession(code, null);
}

export function saveClaimToken(claimToken: string | null): void {
  write(CLAIM_TOKEN_STORAGE_KEY, claimToken);
}

export function clearReportCode(): void {
  write(REPORT_CODE_STORAGE_KEY, null);
  write(CLAIM_TOKEN_STORAGE_KEY, null);
}
