import type { BankEvidenceCode } from "@esg/shared/node";

const DEFAULT_EVIDENCE_CODES: Readonly<Record<string, BankEvidenceCode>> = {
  PRACTICE: "EV-PRACTICE",
  INCIDENT: "EV-INCIDENT",
  NUMBER: "EV-DATA",
  INTEGER: "EV-DATA",
};

export function defaultEvidenceCode(inputType: string): BankEvidenceCode {
  return DEFAULT_EVIDENCE_CODES[inputType] ?? "EV-OPTIONAL";
}

export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

export function nextVersion(base: string, used: ReadonlySet<string>): string {
  const clean = base.replace(/-draft$/i, "");
  const match = /^(.*?)(\d+)(\D*)$/.exec(clean);
  const prefix = match?.[1] ?? `${clean}.`;
  let number = Number(match?.[2] ?? 0);
  let candidate = "";
  do {
    number += 1;
    candidate = `${prefix}${number}`.slice(-30);
  } while (used.has(candidate));
  return candidate;
}
