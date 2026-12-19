import type { Locale } from "@/features/locale/constants";

export function localizedFileUrl(url: string, locale: Locale): string {
  if (locale === "vi") {
    return url;
  }
  return `${url}${url.includes("?") ? "&" : "?"}lang=${locale}`;
}
