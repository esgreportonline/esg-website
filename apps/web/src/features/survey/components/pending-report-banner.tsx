"use client";

import { useState, useSyncExternalStore } from "react";

import { Button, Modal } from "@/components/ui";
import { EmailOtpForm } from "@/features/account";
import { useT } from "@/features/locale";

import { loadExportSession, subscribeExportSession } from "../lib/export-session-storage";

interface PendingReportBannerProps {
  onLinkEmail: () => Promise<void>;
}

export function PendingReportBanner({ onLinkEmail }: PendingReportBannerProps) {
  const t = useT();
  const hasSession = useSyncExternalStore(
    subscribeExportSession,
    () => loadExportSession() !== null,
    () => false,
  );
  const [isLinked, setIsLinked] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  if (!hasSession || isLinked) {
    return null;
  }

  return (
    <>
      <div
        role="status"
        className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-card border border-warning-600/30 bg-warning-50 px-4 py-3 text-sm"
      >
        <p>
          {t(
            "Báo cáo bạn vừa xuất chưa gắn với email và sẽ bị xóa sau 7 ngày. Xác nhận email để giữ lại và xem lại sau.",
          )}
        </p>
        <Button variant="secondary" onClick={() => setIsOpen(true)}>
          {t("Xác nhận email")}
        </Button>
      </div>
      {isOpen ? (
        <Modal
          title={t("Xác nhận email để giữ báo cáo")}
          onClose={() => setIsOpen(false)}
          size="sm"
        >
          <EmailOtpForm
            idPrefix="pending-report"
            onVerified={async () => {
              await onLinkEmail();
              setIsLinked(true);
              setIsOpen(false);
            }}
          />
        </Modal>
      ) : null}
    </>
  );
}
