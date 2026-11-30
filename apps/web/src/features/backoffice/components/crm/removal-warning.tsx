import { RETENTION } from "@esg/shared";
import Link from "next/link";

import { formatDateTime } from "../../lib/dates";
import { RETENTION_PATH } from "../../lib/nav";
import { Notice } from "../states";

export function RemovalWarning({
  removeAt,
  hasExports,
}: {
  removeAt: string;
  hasExports: boolean;
}) {
  return (
    <Notice tone="warning">
      <div className="space-y-2">
        <p className="font-semibold">
          Hồ sơ này sẽ tự xóa sau {formatDateTime(removeAt)}
        </p>
        <p>
          Lý do: chưa có báo cáo nào được xác minh email. Khi hồ sơ bị xóa, thông
          tin liên hệ, lịch sử đồng ý, trạng thái chăm sóc, ghi chú, người phụ
          trách và lịch hẹn mất theo.
        </p>
        <p>Muốn giữ hồ sơ hoặc dữ liệu:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Nhờ doanh nghiệp xác minh email ngay trong lượt xuất báo cáo (trong{" "}
            {RETENTION.verifyAfterExportHours} giờ sau khi xuất). Đã quá giờ thì
            họ xuất lại báo cáo rồi xác minh. Quản trị không làm thay được.
          </li>
          {hasExports ? (
            <li>Tải tệp PDF, Word ở bảng Báo cáo đã xuất bên dưới.</li>
          ) : null}
          <li>
            Ở danh sách Doanh nghiệp, chọn <b>Chờ tự xóa</b> rồi bấm{" "}
            <b>Xuất Excel</b> để lưu thông tin liên hệ và ghi chú.
          </li>
        </ul>
        <p>
          <Link href={RETENTION_PATH} className="text-primary-700 underline">
            Xem toàn bộ quy định tự xóa
          </Link>
        </p>
      </div>
    </Notice>
  );
}
