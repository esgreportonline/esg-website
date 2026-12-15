import { ApiError, apiFetch, apiJson, apiSend } from "@/lib/api-client";

import type {
  AssetMeta,
  AssetProgress,
  CatalogLevel,
  CourseView,
  LearningIndustry,
  ProgressPayload,
} from "../types";

export async function fetchCatalog(): Promise<{ released: boolean; levels: CatalogLevel[] }> {
  return (await apiJson("/learning/catalog")) as { released: boolean; levels: CatalogLevel[] };
}

export async function fetchSignedIn(): Promise<boolean> {
  try {
    const payload = await apiJson("/auth/me", { cache: "no-store" });
    return typeof payload === "object" && payload !== null && "email" in payload;
  } catch {
    return false;
  }
}

export async function fetchMyCourses(): Promise<{ released: boolean; courses: CourseView[] } | null> {
  try {
    return (await apiJson("/learning/my-courses", { cache: "no-store" })) as {
      released: boolean;
      courses: CourseView[];
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export async function enroll(input: {
  level: number;
  industry: LearningIndustry;
  displayName: string;
}): Promise<CourseView> {
  return (await apiSend("/learning/enrollments", "POST", input)) as CourseView;
}

export async function fetchAsset(code: string): Promise<AssetMeta | null> {
  try {
    return (await apiJson(`/learning/assets/${encodeURIComponent(code)}`, { cache: "no-store" })) as AssetMeta;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export async function sendProgress(payload: ProgressPayload, keepalive = false): Promise<AssetProgress> {
  const response = await apiFetch("/learning/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    keepalive,
  });
  return (await response.json()) as AssetProgress;
}
