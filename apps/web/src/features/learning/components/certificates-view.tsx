"use client";

import { Download, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button, Card, Container, LoadingRegion, Skeleton } from "@/components/ui";
import { EmailOtpForm } from "@/features/account";
import { LocaleLink, useT } from "@/features/locale";

import { CATALOG_PATH, INDUSTRY_LABELS, MY_COURSES_PATH, verifyPath } from "../constants";
import { fetchCertificates } from "../services/learning.service";
import type { CredentialView, LearningIndustry } from "../types";

type State =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "failed" }
  | { kind: "ready"; credentials: CredentialView[] };

export function CertificatesView() {
  const t = useT();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchState = useCallback(async (): Promise<State> => {
    try {
      const result = await fetchCertificates();
      return result === null ? { kind: "signed-out" } : { kind: "ready", credentials: result };
    } catch {
      return { kind: "failed" };
    }
  }, []);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    setState(await fetchState());
  }, [fetchState]);

  useEffect(() => {
    let active = true;
    void fetchState().then((next) => {
      if (active) {
        setState(next);
      }
    });
    return () => {
      active = false;
    };
  }, [fetchState]);

  async function download(credential: CredentialView) {
    setBusy(credential.credentialId);
    setError(null);
    try {
      const { generateCertificateBlob } = await import("../certificate/generate-certificate");
      const blob = await generateCertificateBlob(credential, process.env["NEXT_PUBLIC_SITE_URL"] ?? window.location.origin);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${credential.credentialId}.pdf`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError(t("Không tạo được file PDF. Vui lòng thử lại."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <main>
      <Container className="max-w-4xl space-y-6 py-8">
        <h1 className="text-3xl font-bold text-primary-800">{t("Chứng nhận của tôi")}</h1>
        {state.kind === "loading" ? (
          <LoadingRegion label={t("Đang tải...")}>
            <Skeleton className="h-32 w-full" />
          </LoadingRegion>
        ) : null}
        {state.kind === "signed-out" ? <EmailOtpForm idPrefix="certificates" required onVerified={load} /> : null}
        {state.kind === "failed" ? (
          <p role="alert" className="text-sm text-danger-600">
            {t("Không tải được chứng nhận. Vui lòng thử lại.")}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        ) : null}
        {state.kind === "ready" && state.credentials.length === 0 ? (
          <Card className="space-y-3 p-6 text-center">
            <p className="text-sm font-medium">{t("Bạn chưa có chứng nhận nào.")}</p>
            <div className="flex justify-center gap-2">
              <LocaleLink
                href={MY_COURSES_PATH}
                className="inline-flex min-h-10 items-center rounded-control bg-primary-800 px-4 text-sm font-medium text-white hover:bg-primary-900"
              >
                {t("Khóa học của tôi")}
              </LocaleLink>
              <LocaleLink
                href={CATALOG_PATH}
                className="inline-flex min-h-10 items-center rounded-control border border-border px-4 text-sm font-medium hover:bg-surface"
              >
                {t("Xem các cấp")}
              </LocaleLink>
            </div>
          </Card>
        ) : null}
        {state.kind === "ready"
          ? state.credentials.map((credential) => (
              <Card key={credential.credentialId} className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold">
                      Level {credential.level}: {credential.levelName}
                      {credential.industry === "general"
                        ? ""
                        : ` · ${t(INDUSTRY_LABELS[credential.industry as Exclude<LearningIndustry, "general">])}`}
                    </h2>
                    <p className="text-sm text-muted">{credential.recipientName}</p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${credential.status === "issued" ? "bg-primary-50 text-primary-800" : "bg-danger-50 text-danger-600"}`}
                  >
                    {credential.status === "issued" ? t("Còn hiệu lực") : t("Đã bị thu hồi")}
                  </span>
                </div>
                <dl className="grid gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-muted">{t("Mã chứng nhận")}</dt>
                    <dd className="break-all font-medium">{credential.credentialId}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{t("Ngày cấp")}</dt>
                    <dd className="font-medium">{new Date(credential.issuedAt).toLocaleDateString()}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{t("Kết quả")}</dt>
                    <dd className="font-medium">
                      {credential.scoreTotal} · {credential.grade}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap gap-2">
                  {credential.status === "issued" ? (
                    <Button
                      onClick={() => void download(credential)}
                      loading={busy === credential.credentialId}
                      leadingIcon={<Download aria-hidden className="size-4" />}
                    >
                      {t("Tải PDF")}
                    </Button>
                  ) : null}
                  <LocaleLink
                    href={verifyPath(credential.credentialId)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-control border border-border px-4 text-sm font-medium hover:bg-surface"
                  >
                    <ExternalLink aria-hidden className="size-4" />
                    {t("Trang xác minh")}
                  </LocaleLink>
                </div>
              </Card>
            ))
          : null}
      </Container>
    </main>
  );
}
