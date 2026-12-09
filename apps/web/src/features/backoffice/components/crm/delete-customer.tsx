"use client";

import { RETENTION } from "@esg/shared";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, Card } from "@/components/ui";

import { sendJson } from "../../lib/api";
import type { CustomerDetail } from "../../lib/types";
import { ConfirmDialog } from "../confirm-dialog";
import { useNotify } from "../toast";

export function DeleteCustomer({ customer }: { customer: CustomerDetail }) {
  const router = useRouter();
  const notify = useNotify();
  const [isConfirming, setIsConfirming] = useState(false);

  async function handleDelete() {
    await sendJson("DELETE", `/admin/customers/${customer.id}`);
    notify(`Đã xóa hồ sơ ${customer.legalName}.`);
    router.push("/quan-tri/doanh-nghiep");
  }

  return (
    <Card className="space-y-3 p-5">
      <h2 className="text-base">Xóa hồ sơ</h2>
      <p className="text-sm text-muted">
        Dùng khi doanh nghiệp yêu cầu xóa dữ liệu hoặc hồ sơ là dữ liệu rác. Chỉ
        quản trị viên thấy mục này.
      </p>
      <Button
        variant="danger"
        className="w-full"
        leadingIcon={<Trash2 aria-hidden className="size-4" />}
        onClick={() => setIsConfirming(true)}
      >
        Xóa hồ sơ
      </Button>
      {isConfirming ? (
        <ConfirmDialog
          title="Xóa hồ sơ doanh nghiệp?"
          confirmLabel="Xóa vĩnh viễn"
          busyLabel="Đang xóa..."
          onConfirm={handleDelete}
          onCancel={() => setIsConfirming(false)}
        >
          <p>
            Xóa hồ sơ <b>{customer.legalName}</b> cùng thông tin liên hệ, logo,
            lịch sử đồng ý, dữ liệu chăm sóc, <b>{customer.reports.length}</b>{" "}
            báo cáo, <b>{customer.exports.length}</b> lần xuất (PDF, Word), tệp
            minh chứng và bản nháp của các báo cáo đó.
          </p>
          {customer.verified ? (
            <p>
              Hồ sơ này <b>đã xác minh email</b>. Người dùng sẽ không còn thấy
              các báo cáo này ở mục Báo cáo của tôi.
            </p>
          ) : null}
          <p>
            Yêu cầu tư vấn và phản hồi vẫn được giữ, kể cả thông tin liên hệ ghi
            trong đó, chỉ không còn gắn với hồ sơ. Tài khoản đăng nhập của người
            dùng không bị xóa.
          </p>
          <p>
            <b>Không khôi phục được trên trang quản trị.</b> Tệp được xóa hẳn
            khỏi máy chủ sau {RETENTION.removedFileDays} ngày.
          </p>
        </ConfirmDialog>
      ) : null}
    </Card>
  );
}
