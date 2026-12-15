"use client";

import { BadgeCheck, ShieldX } from "lucide-react";
import { useEffect, useState } from "react";

import { Card, Container, LoadingRegion, Skeleton } from "@/components/ui";
import { LocaleLink, useT } from "@/features/locale";

import { CATALOG_PATH, INDUSTRY_LABELS } from "../constants";
import { fetchPublicCredential } from "../services/learning.service";
import type { LearningIndustry, PublicCredentialView } from "../types";

type State =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "missing" }
  | { kind: "ready"; credential: PublicCredentialView };

export function VerifyView({ credentialId }: { credentialId: string }) {
  const t = useT();
  const [state, setState] = useState<State>({ kind: "loading" });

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
                  Level {state.credential.level}: {state.credential.levelName}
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
                <dd className="font-medium">{new Date(state.credential.issuedAt).toLocaleDateString()}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("Đơn vị cấp")}</dt>
                <dd className="font-medium">{state.credential.issuer}</dd>
              </div>
              {state.credential.revokedAt !== null ? (
                <div>
                  <dt className="text-xs text-muted">{t("Ngày thu hồi")}</dt>
                  <dd className="font-medium">{new Date(state.credential.revokedAt).toLocaleDateString()}</dd>
                </div>
              ) : null}
            </dl>
          </Card>
        ) : null}
        <LocaleLink href={CATALOG_PATH} className="inline-block text-sm font-medium text-primary-700 underline">
          {t("Tìm hiểu về chứng chỉ ESG cá nhân")}
        </LocaleLink>
      </Container>
    </main>
  );
}
