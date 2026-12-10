import { RETENTION } from "@esg/shared";
import Link from "next/link";

import { formatDateTime } from "../../lib/dates";
import { RETENTION_PATH } from "../../lib/nav";
import { Notice } from "../states";

function RetentionLink() {
  return (
    <p>
      <Link href={RETENTION_PATH} className="text-primary-700 underline">
        Xem toàn bộ quy định tự xóa
      </Link>
    </p>
  );
}

export function RemovalWarning({
  removeAt,
  hasReports,
  hasExports,
}: {
  removeAt: string;
  hasReports: boolean;
  hasExports: boolean;
}) {
  return (
    <Notice tone="warning">
      <div className="space-y-2">
        <p className="font-semibold">
          Hồ sơ này sẽ tự xóa sau {formatDateTime(removeAt)}
        </p>
        <p>
          Lý do:{" "}
          {hasReports
            ? "chưa có báo cáo nào được xác minh email"
            : "chưa xác minh email, không còn báo cáo nào"}{" "}
          và hồ sơ chưa có dữ liệu chăm sóc. Khi hồ sơ bị xóa, thông tin liên hệ,
          logo và lịch sử đồng ý mất theo.
        </p>
        <p>Muốn giữ:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b>Giữ tất cả:</b> bấm <b>Giữ lại, không tự xóa</b> ở cột bên phải.
            Hồ sơ được đối xử như đã xác minh email: hồ sơ, báo cáo và bản xuất
            đều không bị dọn cho đến khi bạn bỏ giữ.
          </li>
          <li>
            <b>Chỉ giữ hồ sơ:</b> ở khung Chăm sóc khách hàng, đổi trạng thái khác
            Mới, ghi chú, chọn người phụ trách hoặc hẹn ngày liên hệ, rồi bấm{" "}
            <b>Lưu thay đổi</b>.
          </li>
          {hasReports ? (
            <li>
              <b>Giữ cả báo cáo:</b> nhờ doanh nghiệp xác minh email trong{" "}
              {RETENTION.verifyAfterExportDays} ngày sau khi xuất, hoặc dùng nút
              Giữ lại ở trên.
            </li>
          ) : null}
          {hasExports ? (
            <li>Tải tệp PDF, Word ở bảng Báo cáo đã xuất bên dưới trước hạn.</li>
          ) : null}
        </ul>
        <RetentionLink />
      </div>
    </Notice>
  );
}

export function CareKeptNotice({
  hasReports,
  hasExports,
}: {
  hasReports: boolean;
  hasExports: boolean;
}) {
  return (
    <Notice tone={hasReports ? "warning" : "info"}>
      <div className="space-y-2">
        <p className="font-semibold">
          Hồ sơ này được giữ lại vì đã có dữ liệu chăm sóc
        </p>
        {hasReports ? (
          <>
            <p>
              Chưa có báo cáo nào được xác minh email nên <b>báo cáo vẫn tự xóa</b>{" "}
              khi quá hạn. Muốn giữ cả báo cáo, bấm <b>Giữ lại, không tự xóa</b>.
              {hasExports
                ? " Cần giữ tệp thì tải ở bảng Báo cáo đã xuất bên dưới trước hạn ghi ở nhãn Xóa sau."
                : ""}
            </p>
          </>
        ) : (
          <p>
            Hồ sơ không còn báo cáo nào. Nếu bạn bỏ hết dữ liệu chăm sóc (trạng
            thái về Mới, xóa ghi chú, người phụ trách và lịch hẹn), hồ sơ sẽ tự
            xóa sau {RETENTION.emptyCompanyDays} ngày.
          </p>
        )}
        <RetentionLink />
      </div>
    </Notice>
  );
}
