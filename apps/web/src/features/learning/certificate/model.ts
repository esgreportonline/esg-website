import type { CredentialView } from "../types";

export const PATHWAY = [
  { level: 1, name: "Foundation", text: "Core ESG concepts and basic data collection." },
  { level: 2, name: "Practitioner", text: "ESG reporting, supporting evidence and action plans." },
  { level: 3, name: "ESG Lead", text: "Cross-functional strategy, KPIs and implementation." },
  { level: 4, name: "Industry Specialist", text: "Industry-specific ESG project and technical defence." },
  { level: 5, name: "Expert & Educator", text: "Documented projects, teaching and expert presentation." },
] as const;

export const PROGRAM_TITLES: Readonly<Record<number, string>> = {
  1: "ESG Foundations & Report Basics",
  2: "ESG Reporting & Practical Application",
  3: "ESG Leadership & Implementation",
  4: "Industry-Specific ESG Practice",
  5: "ESG Expertise & Education",
};

export const PROGRAM_SUMMARIES: Readonly<Record<number, string>> = {
  1: "has successfully completed the required learning and assessment in core ESG concepts, basic data collection and the use of ESG Report Online.",
  2: "has successfully completed the required learning and assessment in data standardisation, evidence management, ESG reporting and action planning using ESG Report Online.",
  3: "has successfully completed the required learning and assessment in cross-functional ESG strategy, KPI setting and implementation using ESG Report Online.",
  4: "has successfully completed the required learning and assessment in industry-specific ESG practice and technical defence using ESG Report Online.",
  5: "has successfully completed the required learning and assessment in ESG expertise, project documentation and teaching using ESG Report Online.",
};

export const DOMAIN_NAMES: Readonly<Record<string, string>> = {
  environment: "Environment",
  social: "Social",
  governance: "Governance",
  data_evidence: "Data & Evidence",
  reporting_action: "Reporting & Action",
};

export const DOMAIN_COLORS: Readonly<Record<string, string>> = {
  environment: "#1EA362",
  social: "#12B5AE",
  governance: "#F4B731",
  data_evidence: "#3B82F6",
  reporting_action: "#7C5CDB",
};

export const INDUSTRY_NAMES: Readonly<Record<string, string>> = {
  general: "",
  manufacturing: "Manufacturing",
  education: "Education",
  food: "Food",
  hospitality: "Hospitality",
};

export function verifyUrl(origin: string, credentialId: string): string {
  return `${origin.replace(/\/+$/u, "")}/verify/${credentialId}`;
}

export function displayHost(origin: string): string {
  return origin.replace(/^https?:\/\//u, "").replace(/\/+$/u, "");
}

export function formatIssueDate(iso: string): string {
  const date = new Date(iso);
  const month = date.toLocaleString("en-GB", { month: "long", timeZone: "UTC" });
  return `${String(date.getUTCDate()).padStart(2, "0")} ${month} ${date.getUTCFullYear()}`;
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

export function weightNote(domains: CredentialView["domains"]): string {
  const maxes = domains.filter((item) => item.max > 0).map((item) => item.max);
  const equal = maxes.length > 0 && maxes.every((value) => value === maxes[0]);
  return equal
    ? "Domain scores are equally weighted in this assessment."
    : "Domain scores are weighted by the points available in each domain. N/A means the exam had no question in that domain.";
}
