import "server-only";

import { z } from "zod";

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const envSchema = z.object({
  API_INTERNAL_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default("http://localhost:3001"),
  ),
  ENABLE_AI_TOOLS: z
    .preprocess(emptyToUndefined, z.enum(["true", "false"]).default("false"))
    .transform((value) => value === "true"),
  GEMINI_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  GEMINI_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default("gemini-3.8-flash"),
  ),
  ENABLE_BRAND_THEME: z
    .preprocess(emptyToUndefined, z.enum(["true", "false"]).default("false"))
    .transform((value) => value === "true"),
  ENABLE_SAMPLE_FILL: z
    .preprocess(emptyToUndefined, z.enum(["true", "false"]).default("false"))
    .transform((value) => value === "true"),
  GEMINI_BRAND_MODEL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  GEMINI_API_BASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  BRAND_AI_DAILY_LIMIT: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(0).default(30),
  ),
  BRAND_AI_IP_LIMIT: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(0).default(5),
  ),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cached === null) {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      const detail = result.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ");
      throw new Error(`Biến môi trường không hợp lệ. ${detail}`);
    }
    cached = result.data;
  }
  return cached;
}
