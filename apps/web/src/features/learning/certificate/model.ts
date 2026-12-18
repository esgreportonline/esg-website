import type { CredentialView } from "../types";

export const DOMAIN_COLORS: Readonly<Record<string, string>> = {
  environment: "#1EA362",
  social: "#12B5AE",
  governance: "#F4B731",
  data_evidence: "#3B82F6",
  reporting_action: "#7C5CDB",
};

export function verifyUrl(origin: string, credentialId: string): string {
  return `${origin.replace(/\/+$/u, "")}/verify/${credentialId}`;
}

export function displayHost(origin: string): string {
  return origin.replace(/^https?:\/\//u, "").replace(/\/+$/u, "");
}

export function containsCjk(value: string): boolean {
  return /[⺀-鿿豈-﫿＀-￯]/u.test(value);
}

export interface PieSlice {
  domain: string;
  earned: number;
  share: number;
}

export function pieShares(domains: CredentialView["domains"]): { slices: PieSlice[]; total: number } {
  const total = domains.reduce((sum, item) => sum + item.earned, 0);
  if (total <= 0) {
    return { slices: [], total: 0 };
  }
  const raw = domains
    .filter((item) => item.earned > 0)
    .map((item) => {
      const exact = (item.earned / total) * 1000;
      return { domain: item.domain, earned: item.earned, base: Math.floor(exact), frac: exact - Math.floor(exact) };
    });
  let left = 1000 - raw.reduce((sum, item) => sum + item.base, 0);
  const order = [...raw].sort((a, b) => b.frac - a.frac);
  for (const item of order) {
    if (left <= 0) {
      break;
    }
    item.base += 1;
    left -= 1;
  }
  return {
    total,
    slices: raw.map((item) => ({ domain: item.domain, earned: item.earned, share: item.base / 10 })),
  };
}
