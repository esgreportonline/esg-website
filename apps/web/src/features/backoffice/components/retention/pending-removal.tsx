"use client";

import Link from "next/link";

import { withQuery } from "../../lib/api";
import { formatDateTime } from "../../lib/dates";
import { PENDING_REMOVAL_PATH } from "../../lib/nav";
import type { Customer, Paged } from "../../lib/types";
import { useResource } from "../../lib/use-resource";
import { LoadError, Loading, Notice } from "../states";

export function PendingRemoval() {
  const resource = useResource<Paged<Customer>>(
    withQuery("/admin/customers", { autoRemove: "pending", limit: 1 }),
  );
  if (resource.error) {
    return <LoadError error={resource.error} onRetry={resource.reload} />;
  }
  if (resource.data === null) {
    return <Loading rows={1} />;
  }
  const { total, items } = resource.data;
  const soonest = items[0]?.autoRemoveAt ?? null;
  if (total === 0) {
    return (
      <Notice>Hiện không có hồ sơ doanh nghiệp nào đang chờ tự xóa.</Notice>
    );
  }
  return (
    <Notice tone="warning">
      <b>{total} hồ sơ doanh nghiệp đang chờ tự xóa</b> vì chưa xác minh email
      và chưa có dữ liệu chăm sóc.
      {soonest === null ? null : (
        <> Hạn gần nhất: {formatDateTime(soonest)}.</>
      )}{" "}
      <Link href={PENDING_REMOVAL_PATH} className="text-primary-700 underline">
        Xem danh sách
      </Link>
    </Notice>
  );
}
