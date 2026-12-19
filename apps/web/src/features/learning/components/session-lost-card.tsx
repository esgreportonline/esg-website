"use client";

import { Card } from "@/components/ui";
import { EmailOtpForm } from "@/features/account";
import { LocaleLink, useT } from "@/features/locale";

import { CATALOG_PATH } from "../constants";

interface SessionLostCardProps {
  idPrefix: string;
  onVerified: () => Promise<void>;
}

export function SessionLostCard({ idPrefix, onVerified }: SessionLostCardProps) {
  const t = useT();
  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-6">
        <p className="text-sm font-medium">{t("Trình duyệt này chưa có phiên học.")}</p>
        <p className="text-sm text-muted">
          {t("Bạn không cần nhập email để học và làm bài. Hãy chọn khóa học để bắt đầu lại, hoặc nhập email nếu từng xác nhận email để vào lại tiến độ cũ.")}
        </p>
        <LocaleLink href={CATALOG_PATH} className="inline-block text-sm font-medium text-primary-700 underline">
          {t("Chọn khóa học")}
        </LocaleLink>
      </Card>
      <EmailOtpForm idPrefix={idPrefix} onVerified={onVerified} />
    </div>
  );
}
