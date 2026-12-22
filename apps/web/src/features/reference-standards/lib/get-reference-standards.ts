import "server-only";

import {
  EMPTY_REFERENCE_STANDARDS,
  referenceStandardsDisplaySchema,
  type ReferenceStandardsInput,
} from "@esg/shared";

import type { Locale } from "@/features/locale";
import { serverApiJson } from "@/server/api-server";

const REVALIDATE_SECONDS = 60;

export async function getReferenceStandards(locale: Locale): Promise<ReferenceStandardsInput> {
  try {
    const payload = await serverApiJson(`/reference-standards?locale=${locale}`, REVALIDATE_SECONDS);
    const parsed = referenceStandardsDisplaySchema.safeParse(payload);
    return parsed.success ? parsed.data : EMPTY_REFERENCE_STANDARDS;
  } catch (error) {
    console.error(error);
    return EMPTY_REFERENCE_STANDARDS;
  }
}
