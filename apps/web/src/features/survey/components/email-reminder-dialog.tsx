"use client";

import { Button, Modal } from "@/components/ui";
import { EmailOtpForm } from "@/features/account";
import { useT } from "@/features/locale";

export type EmailReminderReason = "draft" | "evidence";

interface EmailReminderDialogProps {
  reason: EmailReminderReason;
  onVerified: (email: string) => Promise<void>;
  onClose: () => void;
}

export function EmailReminderDialog({
  reason,
  onVerified,
  onClose,
}: EmailReminderDialogProps) {
  const t = useT();
  return (
    <Modal title={t("Xác nhận email để lưu trên máy chủ")} onClose={onClose} size="sm">
      <p className="text-sm text-muted">
        {reason === "evidence"
          ? t(
              "Tệp minh chứng chỉ được lưu trên máy chủ khi email của bạn đã được xác nhận. Nếu chưa xác nhận, tệp chỉ nằm trong trình duyệt này và sẽ mất khi bạn tải lại trang.",
            )
          : t(
              "Bản nháp của bạn đang được lưu trong trình duyệt này. Xác nhận email để lưu thêm trên máy chủ và mở lại ở thiết bị khác.",
            )}
      </p>
      <div className="mt-5">
        <EmailOtpForm idPrefix="reminder-dialog" onVerified={onVerified} />
      </div>
      <div className="mt-5 border-t border-border pt-4">
        <Button variant="secondary" className="w-full" onClick={onClose}>
          {t("Để sau, giữ trong trình duyệt")}
        </Button>
      </div>
    </Modal>
  );
}
