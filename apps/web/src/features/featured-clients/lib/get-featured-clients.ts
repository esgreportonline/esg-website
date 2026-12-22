import "server-only";

import {
  EMPTY_FEATURED_CLIENTS,
  featuredClientsDisplaySchema,
  type FeaturedClientsInput,
} from "@esg/shared";

import type { Locale } from "@/features/locale";
import { serverApiJson } from "@/server/api-server";

const REVALIDATE_SECONDS = 60;

export async function getFeaturedClients(locale: Locale): Promise<FeaturedClientsInput> {
  try {
    const payload = await serverApiJson(`/featured-clients?locale=${locale}`, REVALIDATE_SECONDS);
    const parsed = featuredClientsDisplaySchema.safeParse(payload);
    return parsed.success ? parsed.data : EMPTY_FEATURED_CLIENTS;
  } catch (error) {
    console.error(error);
    return EMPTY_FEATURED_CLIENTS;
  }
}
