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
              ? t("Đã lưu lúc {time}", {
                  time: formatSavedAt(state.syncedAt, locale),
                })
              : state.status === "syncing"
                ? t("Đang lưu...")
                : state.status === "error"
                  ? t("Chưa lưu được bản nháp. Vui lòng thử lại.")
                  : t("Bản nháp sẽ được lưu khi bạn bấm lưu.")}
          </span>
        </p>
      ) : (
        <div className="space-y-2">
          <p className="flex items-start gap-2 text-xs text-muted">
            <CloudOff aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <span>{t("Bản nháp đang được giữ trên thiết bị này.")}</span>
          </p>
          <Button variant="secondary" size="sm" className="w-full" onClick={onRequestVerify}>
            {t("Xác nhận email để xem lại báo cáo sau")}
          </Button>
        </div>
      )}
      {remote !== null ? (
        <Modal title={t("Bạn đã có một bản nháp đã lưu")} onClose={state.keepLocal} dismissible={false} size="sm">
          <p className="text-sm text-muted">
            {t(
              "Tài khoản của bạn đã có một bản nháp khác (lưu lúc {time}). Bạn muốn dùng bản nào?",
              { time: formatSavedAt(remote.snapshot.savedAt, locale) },
            )}
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Button onClick={state.useRemote}>{t("Dùng bản đã lưu trong tài khoản")}</Button>
            <Button variant="secondary" onClick={state.keepLocal}>
              {t("Giữ bản hiện tại và ghi đè")}
            </Button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
