import { ApiError, apiFetch, apiJson, apiSend } from "@/lib/api-client";

import type {
  AssetMeta,
  AssetProgress,
  AttemptView,
  CredentialView,
  ExamOverview,
  PracticeFile,
  PracticeOverview,
  PracticeSubmission,
  PublicCredentialView,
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
    return (
      typeof payload === "object" &&
      payload !== null &&
      "email" in payload &&
      typeof (payload as { email: unknown }).email === "string"
    );
  } catch {
    return false;
  }
}

export async function ensureLearnerSession(): Promise<void> {
  await apiSend("/auth/guest", "POST");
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

export async function fetchExamOverview(): Promise<ExamOverview[]> {
  const payload = (await apiJson("/learning/exams/overview", { cache: "no-store" })) as { items: ExamOverview[] };
  return payload.items;
}

export async function startExam(input: { enrollmentId: string; displayName: string }): Promise<AttemptView> {
  return (await apiSend("/learning/exams/attempts", "POST", input)) as AttemptView;
}

export async function fetchAttempt(id: string): Promise<AttemptView | null> {
  try {
    return (await apiJson(`/learning/exams/attempts/${encodeURIComponent(id)}`, { cache: "no-store" })) as AttemptView;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 404)) {
      return null;
    }
    throw error;
  }
}

export async function saveAnswers(
  id: string,
  answers: readonly { code: string; selected: number[] }[],
): Promise<void> {
  await apiSend(`/learning/exams/attempts/${encodeURIComponent(id)}/answers`, "PUT", { answers });
}

export async function submitAttempt(
  id: string,
  answers: readonly { code: string; selected: number[] }[],
): Promise<AttemptView> {
  return (await apiSend(`/learning/exams/attempts/${encodeURIComponent(id)}/submit`, "POST", {
    answers,
  })) as AttemptView;
}

export async function fetchCertificates(): Promise<CredentialView[] | null> {
  try {
    const payload = (await apiJson("/learning/certificates", { cache: "no-store" })) as {
      credentials: CredentialView[];
    };
    return payload.credentials;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export async function fetchPublicCredential(id: string): Promise<PublicCredentialView | null> {
  try {
    return (await apiJson(`/public/credentials/${encodeURIComponent(id)}`, {
      cache: "no-store",
    })) as PublicCredentialView;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
      return null;
    }
    throw error;
  }
}

export async function fetchPractice(enrollmentId: string): Promise<PracticeOverview | null> {
  try {
    return (await apiJson(`/learning/practice/enrollments/${encodeURIComponent(enrollmentId)}`, {
      cache: "no-store",
    })) as PracticeOverview;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 404)) {
      return null;
    }
    throw error;
  }
}

export async function uploadPracticeFile(file: File): Promise<PracticeFile> {
  const body = new FormData();
  body.append("file", file, file.name);
  const response = await apiFetch("/learning/practice/files", { method: "POST", body });
  return (await response.json()) as PracticeFile;
}

export async function submitPractice(input: {
  enrollmentId: string;
  summary: string;
  links: string[];
  fileIds: string[];
  locale: string;
}): Promise<PracticeSubmission> {
  return (await apiSend("/learning/practice/submissions", "POST", input)) as PracticeSubmission;
}

export const practiceFileUrl = (submissionId: string, fileId: string): string =>
  `/api/v1/learning/practice/submissions/${encodeURIComponent(submissionId)}/files/${encodeURIComponent(fileId)}`;
