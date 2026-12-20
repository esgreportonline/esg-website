"use client";

import { Copy, Download, ExternalLink, Languages, Share2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button, Card, Container, LoadingRegion, Modal, Skeleton } from "@/components/ui";
import { EmailOtpForm, useSessionEmail } from "@/features/account";
import { LocaleLink, useLocale, useT } from "@/features/locale";
import { HTML_LANG, LOCALE_LABELS, type Locale } from "@/features/locale/constants";

import { CATALOG_PATH, INDUSTRY_LABELS, MY_COURSES_PATH, verifyPath } from "../constants";
import { gradeLabel, levelLabel } from "../certificate/copy";
import { downloadCertificate } from "../certificate/download-certificate";
import { fetchCertificates } from "../services/learning.service";
import type { CredentialView, LearningIndustry } from "../types";

type State =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "failed" }
  | { kind: "ready"; credentials: CredentialView[] };

function siteOrigin(): string {
  return process.env["NEXT_PUBLIC_SITE_URL"] ?? window.location.origin;
}

function linkedInUrl(credential: CredentialView): string {
  const issued = new Date(credential.issuedAt);
  const params = new URLSearchParams({
    startTask: "CERTIFICATION_NAME",
    name: `ESG Report Online - Level ${credential.level}: ${credential.levelName}`,
    organizationName: "ESG Report Online",
    issueYear: String(issued.getFullYear()),
    issueMonth: String(issued.getMonth() + 1),
    certUrl: `${siteOrigin()}${verifyPath(credential.credentialId)}`,
    certId: credential.credentialId,
  });
  return `https://www.linkedin.com/profile/add?${params.toString()}`;
}

export function CertificatesView() {
  const t = useT();
  const locale = useLocale();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const session = useSessionEmail();
  const [pending, setPending] = useState<{ credential: CredentialView; language: Locale } | null>(null);

  async function copyLink(credential: CredentialView) {
    try {
      await navigator.clipboard.writeText(`${siteOrigin()}${verifyPath(credential.credentialId)}`);
      setCopied(credential.credentialId);
      window.setTimeout(() => setCopied(null), 3000);
    } catch {
      setError(t("Không sao chép được liên kết."));
    }
  }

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

  async function requestDownload(credential: CredentialView, language: Locale) {
    if (session.email === null) {
      setPending({ credential, language });
      return;
    }
    await download(credential, language);
  }

  async function download(credential: CredentialView, language: Locale) {
    setBusy(credential.credentialId);
    setError(null);
    try {
      await downloadCertificate(credential, language);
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
        {state.kind === "ready" && state.credentials.length > 0 && locale !== "en" ? (
          <p className="text-sm text-muted">
            {t("File PDF mặc định bằng tiếng Anh để dùng thống nhất khi xác minh và chia sẻ. Bản dịch theo ngôn ngữ của bạn chỉ để tham khảo.")}
          </p>
        ) : null}
        {state.kind === "loading" ? (
          <LoadingRegion label={t("Đang tải...")}>
            <Skeleton className="h-32 w-full" />
          </LoadingRegion>
        ) : null}
        {state.kind === "signed-out" ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">{t("Đã học trước đây? Xác nhận email để xem lại chứng nhận.")}</p>
            <EmailOtpForm
              idPrefix="certificates"
              required
              onVerified={async () => {
                await session.refresh();
                await load();
              }}
            />
          </div>
        ) : null}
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
                      {t("Cấp {level}: {name}", { level: credential.level, name: levelLabel(locale, credential.level, credential.levelName) })}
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
                    <dd className="font-medium">{new Date(credential.issuedAt).toLocaleDateString(HTML_LANG[locale])}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{t("Kết quả")}</dt>
                    <dd className="font-medium">
                      {credential.scoreTotal} · {gradeLabel(locale, credential.grade)}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap gap-2">
                  {credential.status === "issued" ? (
                    <Button
                      onClick={() => void requestDownload(credential, "en")}
                      loading={busy === credential.credentialId}
                      leadingIcon={<Download aria-hidden className="size-4" />}
                    >
                      {t("Tải PDF")}
                    </Button>
                  ) : null}
                  {credential.status === "issued" && locale !== "en" ? (
                    <button
                      type="button"
                      disabled={busy === credential.credentialId}
                      onClick={() => void requestDownload(credential, locale)}
                      className="inline-flex min-h-10 items-center gap-2 rounded-control px-2 text-sm font-medium text-primary-700 underline-offset-2 hover:underline disabled:opacity-60"
                    >
                      <Languages aria-hidden className="size-4" />
                      {t("Tải bản {language}", { language: LOCALE_LABELS[locale] })}
                    </button>
                  ) : null}
                  {credential.status === "issued" ? (
                    <a
                      href={linkedInUrl(credential)}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex min-h-10 items-center gap-2 rounded-control border border-border px-4 text-sm font-medium hover:bg-surface"
                    >
                      <Share2 aria-hidden className="size-4" />
                      {t("Thêm vào LinkedIn")}
                    </a>
                  ) : null}
                  {credential.status === "issued" ? (
                    <button
                      type="button"
                      onClick={() => void copyLink(credential)}
                      className="inline-flex min-h-10 items-center gap-2 rounded-control border border-border px-4 text-sm font-medium hover:bg-surface"
                    >
                      <Copy aria-hidden className="size-4" />
                      {copied === credential.credentialId ? t("Đã sao chép") : t("Sao chép liên kết xác minh")}
                    </button>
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
      {pending !== null ? (
        <Modal title={t("Nhập email để tải chứng nhận")} onClose={() => setPending(null)} size="sm">
          <div className="space-y-3">
            <p className="text-sm text-muted">
              {t("Chúng tôi dùng email để lưu chứng nhận của bạn, giúp bạn xem và tải lại trên mọi thiết bị.")}
            </p>
            <EmailOtpForm
              idPrefix="certificate-download"
              required
              onVerified={async () => {
                const request = pending;
                setPending(null);
                await session.refresh();
                await download(request.credential, request.language);
              }}
            />
          </div>
        </Modal>
      ) : null}
    </main>
  );
}
