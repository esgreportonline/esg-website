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
    <div className="border-t border-border px-5 py-3">
      {isVerified ? (
        <p role="status" className="flex items-center gap-2 text-xs text-muted">
          <Cloud aria-hidden className="size-4" />
          {state.status === "synced" && state.syncedAt !== null
            ? t("Đã lưu trên máy chủ lúc {time}", {
                time: formatSavedAt(state.syncedAt, locale),
              })
            : state.status === "syncing"
              ? t("Đang lưu trên máy chủ...")
              : state.status === "error"
                ? t("Chưa lưu được trên máy chủ. Bản nháp vẫn nằm trong trình duyệt.")
                : t("Bản nháp được lưu trên máy chủ khi bạn lưu.")}
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-xs text-muted">
            <CloudOff aria-hidden className="size-4" />
            {t("Bản nháp và tệp minh chứng đang chỉ lưu trong trình duyệt này.")}
          </p>
          <Button variant="secondary" onClick={onRequestVerify}>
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
