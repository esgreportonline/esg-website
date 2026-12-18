"use client";

import { BadgeCheck, Download, ShieldX } from "lucide-react";
import { useEffect, useState } from "react";

import { Button, Card, Container, LoadingRegion, Skeleton } from "@/components/ui";
import { LocaleLink, useLocale, useT } from "@/features/locale";
import { HTML_LANG } from "@/features/locale/constants";

import { levelLabel } from "../certificate/copy";
import { downloadCertificate } from "../certificate/download-certificate";
import { CATALOG_PATH, CERTIFICATES_PATH, INDUSTRY_LABELS } from "../constants";
import { fetchCertificates, fetchPublicCredential } from "../services/learning.service";
import type { CredentialView, LearningIndustry, PublicCredentialView } from "../types";

type State =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "missing" }
  | { kind: "ready"; credential: PublicCredentialView };

export function VerifyView({ credentialId }: { credentialId: string }) {
  const t = useT();
  const locale = useLocale();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [mine, setMine] = useState<CredentialView | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPublicCredential(credentialId)
      .then((credential): State => (credential === null ? { kind: "missing" } : { kind: "ready", credential }))
      .catch((): State => ({ kind: "failed" }))
      .then((next) => {
        if (active) {
          setState(next);
        }
      });
    return () => {
      active = false;
    };
  }, [credentialId]);

  useEffect(() => {
    let active = true;
    fetchCertificates()
      .then((list) => {
        if (active) {
          setMine(list?.find((item) => item.credentialId === credentialId) ?? null);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [credentialId]);

  async function download(credential: CredentialView) {
    setDownloading(true);
    setDownloadFailed(false);
    try {
      await downloadCertificate(credential, locale);
    } catch {
      setDownloadFailed(true);
    } finally {
      setDownloading(false);
    }
  }

  const valid = state.kind === "ready" && state.credential.status === "issued";

  return (
    <main>
      <Container className="max-w-2xl space-y-6 py-10">
        <h1 className="text-3xl font-bold text-primary-800">{t("Xác minh chứng nhận")}</h1>
        {state.kind === "loading" ? (
          <LoadingRegion label={t("Đang tải...")}>
            <Skeleton className="h-40 w-full" />
          </LoadingRegion>
        ) : null}
        {state.kind === "failed" ? (
          <p role="alert" className="text-sm text-danger-600">
            {t("Không kiểm tra được lúc này. Vui lòng thử lại sau.")}
          </p>
        ) : null}
        {state.kind === "missing" ? (
          <Card className="space-y-2 p-6">
            <div className="flex items-center gap-2 text-danger-600">
              <ShieldX aria-hidden className="size-6" />
              <p className="font-semibold">{t("Không tìm thấy chứng nhận")}</p>
            </div>
            <p className="text-sm text-muted">
              {t("Mã {id} không khớp với chứng nhận nào do ESG Report Online cấp.", { id: credentialId })}
            </p>
          </Card>
        ) : null}
        {state.kind === "ready" ? (
          <Card className="space-y-5 p-6">
            <div className={`flex items-center gap-2 ${valid ? "text-primary-700" : "text-danger-600"}`}>
              {valid ? <BadgeCheck aria-hidden className="size-6" /> : <ShieldX aria-hidden className="size-6" />}
              <p className="text-lg font-semibold">
                {valid ? t("Chứng nhận hợp lệ") : t("Chứng nhận đã bị thu hồi")}
              </p>
            </div>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">{t("Người được cấp")}</dt>
                <dd className="text-base font-semibold">{state.credential.recipientName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("Cấp chứng nhận")}</dt>
                <dd className="font-medium">
                  {t("Cấp {level}: {name}", { level: state.credential.level, name: levelLabel(locale, state.credential.level, state.credential.levelName) })}
                  {state.credential.industry === "general"
                    ? ""
                    : ` · ${t(INDUSTRY_LABELS[state.credential.industry as Exclude<LearningIndustry, "general">])}`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("Mã chứng nhận")}</dt>
                <dd className="break-all font-medium">{state.credential.credentialId}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("Ngày cấp")}</dt>
                <dd className="font-medium">{new Date(state.credential.issuedAt).toLocaleDateString(HTML_LANG[locale])}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("Đơn vị cấp")}</dt>
                <dd className="font-medium">{state.credential.issuer}</dd>
              </div>
              {state.credential.revokedAt !== null ? (
                <div>
                  <dt className="text-xs text-muted">{t("Ngày thu hồi")}</dt>
                  <dd className="font-medium">{new Date(state.credential.revokedAt).toLocaleDateString(HTML_LANG[locale])}</dd>
                </div>
              ) : null}
            </dl>
          </Card>
        ) : null}
        {state.kind === "ready" && mine !== null ? (
          <Card className="space-y-3 p-6">
            <p className="font-semibold">{t("Đây là chứng nhận của bạn")}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                loading={downloading}
                leadingIcon={<Download aria-hidden className="size-4" />}
                onClick={() => void download(mine)}
              >
                {t("Tải PDF")}
              </Button>
              <LocaleLink
                href={CERTIFICATES_PATH}
                className="inline-flex min-h-10 items-center rounded-control border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-muted"
              >
                {t("Chứng nhận của tôi")}
              </LocaleLink>
            </div>
            {downloadFailed ? (
              <p role="alert" className="text-sm text-danger-600">
                {t("Không tạo được file PDF. Vui lòng thử lại.")}
              </p>
            ) : null}
          </Card>
        ) : null}
        <LocaleLink href={CATALOG_PATH} className="inline-block text-sm font-medium text-primary-700 underline">
          {t("Tìm hiểu về chứng chỉ ESG cá nhân")}
        </LocaleLink>
      </Container>
    </main>
  );
}
