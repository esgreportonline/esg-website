"use client";

import { Pin, PinOff } from "lucide-react";
import { useState } from "react";

import { Button, Card } from "@/components/ui";

import { errorMessage, sendJson } from "../../lib/api";
import { formatDateTime } from "../../lib/dates";
import type { CustomerDetail } from "../../lib/types";
import { ConfirmDialog } from "../confirm-dialog";
import { useNotify } from "../toast";

export function RetentionHold({
  customer,
  onChanged,
}: {
  customer: CustomerDetail;
  onChanged: (next: CustomerDetail) => void;
}) {
  const notify = useNotify();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const held = customer.retentionHeldAt !== null;

  async function change(retentionHold: boolean) {
    const next = await sendJson<CustomerDetail>(
      "PATCH",
      `/admin/customers/${customer.id}`,
      { retentionHold },
    );
    onChanged(next);
    notify(
      retentionHold
        ? "Đã giữ lại hồ sơ, không tự xóa."
        : "Đã bỏ giữ, hồ sơ quay lại quy tắc tự xóa thông thường.",
    );
  }

  async function handleHold() {
    if (isSaving) {
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await change(true);
    } catch (caught) {
      setError(errorMessage(caught, "Không giữ lại được hồ sơ."));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card className="space-y-3 p-5">
      <h2 className="text-base">Giữ lại, không tự xóa</h2>
      {held ? (
        <>
          <p className="text-sm text-muted">
            Đang giữ lại từ {formatDateTime(customer.retentionHeldAt)}. Hồ sơ,
            báo cáo và bản xuất của doanh nghiệp này không bị tự xóa, giống như
            hồ sơ đã xác minh email.
          </p>
          <Button
            variant="secondary"
            className="w-full"
            leadingIcon={<PinOff aria-hidden className="size-4" />}
            onClick={() => setIsConfirming(true)}
          >
            Bỏ giữ lại
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            Dừng việc tự xóa doanh nghiệp này cho đến khi bạn bỏ giữ. Hồ sơ,
            báo cáo và bản xuất được đối xử như đã xác minh email.
          </p>
          <Button
            className="w-full"
            loading={isSaving}
            leadingIcon={<Pin aria-hidden className="size-4" />}
            onClick={handleHold}
          >
            Giữ lại, không tự xóa
          </Button>
        </>
      )}
      {error ? (
        <p role="alert" className="text-sm text-danger-600">
          {error}
        </p>
      ) : null}
      {isConfirming ? (
        <ConfirmDialog
          title="Bỏ giữ lại hồ sơ này?"
          confirmLabel="Bỏ giữ lại"
          busyLabel="Đang lưu..."
          tone="primary"
          onConfirm={async () => {
            await change(false);
            setIsConfirming(false);
          }}
          onCancel={() => setIsConfirming(false)}
        >
          <p>
            Hồ sơ <b>{customer.legalName}</b> quay lại quy tắc thông thường. Nếu
            chưa xác minh email, báo cáo và bản xuất đã quá hạn sẽ bị xóa ở lần
            dọn tự động kế tiếp (chạy mỗi giờ).
          </p>
        </ConfirmDialog>
      ) : null}
    </Card>
  );
}
