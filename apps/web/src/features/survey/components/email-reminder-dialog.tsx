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
    <Modal title={t("Xác nhận email để xem lại báo cáo sau")} onClose={onClose} size="sm">
      <p className="text-sm text-muted">
        {reason === "evidence"
          ? t(
              "Xác nhận email để xem lại báo cáo này ở lần sau. Hãy giữ sẵn tệp minh chứng của bạn, vì khi tải lại trang bạn có thể cần thêm lại.",
            )
          : t(
              "Xác nhận email để xem lại báo cáo này ở lần sau, kể cả khi dùng thiết bị khác.",
            )}
      </p>
      <div className="mt-5">
        <EmailOtpForm idPrefix="reminder-dialog" onVerified={onVerified} />
      </div>
      <div className="mt-5 border-t border-border pt-4">
        <Button variant="secondary" className="w-full" onClick={onClose}>
          {t("Để sau")}
        </Button>
      </div>
    </Modal>
  );
}
