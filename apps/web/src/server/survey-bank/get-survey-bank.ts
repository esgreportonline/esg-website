import "server-only";

import { surveySchema } from "@esg/shared";
import type { Survey } from "@esg/shared";

import type { Locale } from "@/features/locale";

import { serverApiJson } from "../api-server";

const REVALIDATE_SECONDS = 60;

const lastGood = new Map<Locale, Survey>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function fetchSurvey(locale: Locale): Promise<Survey> {
  const payload = await serverApiJson(`/survey-bank?locale=${locale}`, REVALIDATE_SECONDS);
  const parsed = surveySchema.safeParse(isRecord(payload) ? payload["survey"] : null);
  if (!parsed.success) {
    throw new Error("Bộ câu hỏi không đúng định dạng");
  }
  return parsed.data;
}

export async function getSurveyBank(locale: Locale = "vi"): Promise<Survey> {
  try {
    const survey = await fetchSurvey(locale);
    lastGood.set(locale, survey);
    return survey;
  } catch (error) {
    const stale = lastGood.get(locale);
    if (stale !== undefined) {
      console.error(error);
      return stale;
    }
    throw error;
  }
}
