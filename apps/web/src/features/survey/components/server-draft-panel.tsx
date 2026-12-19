"use client";

import { Cloud, CloudOff } from "lucide-react";

import { Button, Modal } from "@/components/ui";
import { useLocale, useT } from "@/features/locale";

import { formatSavedAt } from "../lib/format-saved-at";
import type { ServerDraftState } from "../hooks/use-server-draft";

interface ServerDraftPanelProps {
  isVerified: boolean;
  state: ServerDraftState;
  onRequestVerify: () => void;
}

export function ServerDraftPanel({ isVerified, state, onRequestVerify }: ServerDraftPanelProps) {
  const t = useT();
  const locale = useLocale();
  const { remote } = state;
  return (
    <div className="rounded-card border border-border bg-surface-muted px-3 py-2.5">
      {isVerified ? (
        <p role="status" className="flex items-start gap-2 text-xs text-muted">
          <Cloud aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {state.status === "synced" && state.syncedAt !== null
              ? t("Đã lưu trên máy chủ lúc {time}", {
                  time: formatSavedAt(state.syncedAt, locale),
                })
              : state.status === "syncing"
                ? t("Đang lưu trên máy chủ...")
                : state.status === "error"
                  ? t("Chưa lưu được trên máy chủ. Bản nháp vẫn nằm trong trình duyệt.")
                  : t("Bản nháp được lưu trên máy chủ khi bạn lưu.")}
          </span>
        </p>
      ) : (
        <div className="space-y-2">
          <p className="flex items-start gap-2 text-xs text-muted">
            <CloudOff aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <span>{t("Bản nháp và tệp minh chứng đang chỉ lưu trong trình duyệt này.")}</span>
          </p>
          <Button variant="secondary" size="sm" className="w-full" onClick={onRequestVerify}>
            {t("Xác nhận email để lưu trên máy chủ")}
          </Button>
        </div>
      )}
      {remote !== null ? (
        <Modal title={t("Đã có bản nháp trên máy chủ")} onClose={state.keepLocal} dismissible={false} size="sm">
          <p className="text-sm text-muted">
            {t(
              "Máy chủ đang có một bản nháp khác (lưu lúc {time}). Bạn muốn dùng bản nào?",
              { time: formatSavedAt(remote.snapshot.savedAt, locale) },
            )}
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Button onClick={state.useRemote}>{t("Dùng bản trên máy chủ")}</Button>
            <Button variant="secondary" onClick={state.keepLocal}>
              {t("Giữ bản trong trình duyệt và ghi đè")}
            </Button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
