import "server-only";

import { EMPTY_PRESS, pressDisplaySchema, type PressInput } from "@esg/shared";

import type { Locale } from "@/features/locale";
import { serverApiJson } from "@/server/api-server";

const REVALIDATE_SECONDS = 60;

export async function getPress(locale: Locale = "vi"): Promise<PressInput> {
  try {
    const payload = await serverApiJson(`/press?locale=${locale}`, REVALIDATE_SECONDS);
    const parsed = pressDisplaySchema.safeParse(payload);
    return parsed.success ? parsed.data : EMPTY_PRESS;
  } catch (error) {
    console.error(error);
    return EMPTY_PRESS;
  }
}
