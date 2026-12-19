export const CONTENT_LOCALES = ["en", "fr", "zh"] as const;

export type ContentLocale = (typeof CONTENT_LOCALES)[number];

export function parseContentLocale(raw: unknown): ContentLocale | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return CONTENT_LOCALES.find((locale) => locale === value) ?? null;
}
