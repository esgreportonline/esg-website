"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button, Input, Select, Textarea } from "@/components/ui";
import { Badge } from "@/features/backoffice/components/badge";
import { ConfirmDialog } from "@/features/backoffice/components/confirm-dialog";
import { DataTable } from "@/features/backoffice/components/data-table";
import { PageHeader } from "@/features/backoffice/components/page-header";
import { LoadError, Loading, Notice } from "@/features/backoffice/components/states";
import { useNotify } from "@/features/backoffice/components/toast";
import { sendJson, withQuery } from "@/features/backoffice/lib/api";
import { formatDateTime } from "@/features/backoffice/lib/dates";
import { useResource } from "@/features/backoffice/lib/use-resource";

import type { AdminCredential } from "../types";

export function CredentialsPage() {
  const notify = useNotify();
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [revoking, setRevoking] = useState<AdminCredential | null>(null);
  const [reason, setReason] = useState("");
  const resource = useResource<{ credentials: AdminCredential[] }>(
    withQuery("/admin/learning/credentials", { q: q === "" ? undefined : q, status: status === "" ? undefined : status }),
  );
  const credentials = resource.data?.credentials ?? [];

  async function revoke(credential: AdminCredential) {
    await sendJson("POST", `/admin/learning/credentials/${credential.id}/revoke`, { reason: reason.trim() });
    setRevoking(null);
    setReason("");
    notify(`Đã thu hồi chứng nhận ${credential.credentialId}.`);
    resource.reload();
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Chứng nhận đã cấp"
        description="Tra cứu theo mã hoặc tên. Chứng nhận bị thu hồi vẫn có trang xác minh nhưng hiện trạng thái đã thu hồi. Chỉ quản trị viên được thu hồi."
        actions={
          <Link
            href="/quan-tri/hoc-tap"
            className="inline-flex min-h-10 items-center rounded-control border border-border px-4 text-sm font-medium hover:bg-surface-muted"
          >
            Quay lại nội dung học
          </Link>
        }
      />
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setQ(draft.trim());
        }}
      >
        <div className="w-full max-w-sm">
          <Input
            aria-label="Tìm theo mã hoặc tên"
            placeholder="Mã hoặc tên người nhận"
            value={draft}
            maxLength={80}
            onChange={(event) => setDraft(event.target.value)}
          />
        </div>
        <div className="w-44">
          <Select
            aria-label="Trạng thái"
            value={status}
            placeholder="Mọi trạng thái"
            options={[
              { value: "issued", label: "Còn hiệu lực" },
              { value: "revoked", label: "Đã thu hồi" },
            ]}
            onChange={(event) => setStatus(event.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" leadingIcon={<Search aria-hidden className="size-4" />}>
          Tìm
        </Button>
      </form>
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.loading && !resource.data ? <Loading rows={4} /> : null}
      {resource.data && credentials.length === 0 ? <Notice>Chưa có chứng nhận nào khớp.</Notice> : null}
      {credentials.length > 0 ? (
        <DataTable
          label="Chứng nhận đã cấp"
          rows={credentials}
          rowKey={(credential) => credential.id}
          busy={resource.loading}
          empty=""
          minWidth="min-w-220"
          columns={[
            {
              header: "Mã",
              cell: (credential) => (
                <a
                  href={`/verify/${credential.credentialId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-primary-700 hover:underline"
                >
                  {credential.credentialId}
                </a>
              ),
            },
            {
              header: "Người nhận",
              cell: (credential) => (
                <>
                  {credential.recipientName}
                  {credential.email ? <div className="text-xs text-muted">{credential.email}</div> : null}
                </>
              ),
            },
            { header: "Cấp", cell: (credential) => `Level ${credential.level} · ${credential.levelName}` },
            { header: "Điểm", cell: (credential) => `${credential.scoreTotal} · ${credential.grade}` },
            { header: "Ngày cấp", cell: (credential) => formatDateTime(credential.issuedAt) },
            {
              header: "Trạng thái",
              cell: (credential) => (
                <>
                  <Badge tone={credential.status === "issued" ? "green" : "red"}>
                    {credential.status === "issued" ? "Còn hiệu lực" : "Đã thu hồi"}
                  </Badge>
                  {credential.revokedReason ? (
                    <div className="max-w-64 break-words text-xs text-muted">{credential.revokedReason}</div>
                  ) : null}
                </>
              ),
            },
            {
              header: <span className="sr-only">Thao tác</span>,
              cell: (credential) =>
                credential.status === "issued" ? (
                  <div className="flex justify-end">
                    <Button variant="secondary" onClick={() => setRevoking(credential)}>
                      Thu hồi
                    </Button>
                  </div>
                ) : null,
            },
          ]}
        />
      ) : null}
      {revoking ? (
        <ConfirmDialog
          title="Thu hồi chứng nhận?"
          confirmLabel="Thu hồi"
          busyLabel="Đang thu hồi..."
          onCancel={() => {
            setRevoking(null);
            setReason("");
          }}
          onConfirm={async () => {
            if (reason.trim().length < 5) {
              throw new Error("Nhập lý do thu hồi (ít nhất 5 ký tự).");
            }
            await revoke(revoking);
          }}
        >
          <p>
            Chứng nhận {revoking.credentialId} của {revoking.recipientName} sẽ hiện trạng thái “đã thu hồi” ở trang xác
            minh và người dùng không tải lại được PDF. Có thể thi lại để được cấp chứng nhận mới. Việc này được ghi nhật ký.
          </p>
          <Textarea
            aria-label="Lý do thu hồi"
            placeholder="Lý do thu hồi"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
          />
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
