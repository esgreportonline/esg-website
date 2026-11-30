"use client";

import { RETENTION } from "@esg/shared";

import { Card } from "@/components/ui";
import { cn } from "@/lib/cn";

import { canAccess } from "../../lib/nav";
import {
  KEPT_ITEMS,
  MANUAL_REMOVALS,
  RETENTION_GROUPS,
  TECHNICAL_RULES,
  type RetentionRule,
} from "../../lib/retention-rules";
import { useAdmin } from "../admin-shell";
import { Badge } from "../badge";
import { PageHeader } from "../page-header";
import { Notice } from "../states";
import { PendingRemoval } from "./pending-removal";

function RuleCard({ rule }: { rule: RetentionRule }) {
  const rows = [
    { label: "Khi nào bị xóa", value: rule.when },
    { label: "Mất những gì", value: rule.lost },
    { label: "Muốn giữ thì làm gì", value: rule.keep },
  ];
  return (
    <Card
      className={cn("space-y-3 p-4", rule.important && "border-[#ecd9ac]")}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-bold">{rule.title}</h3>
        {rule.important ? <Badge tone="amber">Cần chú ý</Badge> : null}
      </div>
      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[11rem_minmax(0,1fr)]">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-muted">{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function BulletCard({
  title,
  items,
}: {
  title: string;
  items: readonly string[];
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-base">{title}</h2>
      <Card className="p-4">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

export function RetentionPage() {
  const { role } = useAdmin();
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Dữ liệu tự xóa"
        description="Hệ thống tự dọn những gì, khi nào dọn và làm sao để giữ lại."
      />
      <Notice>
        Dữ liệu quá hạn theo trang này được hệ thống tự dọn, đó không phải lỗi.
        Dữ liệu đã dọn <b>không khôi phục được trên trang quản trị</b>. Nếu mất
        thứ không nằm trong các trường hợp dưới đây, hãy báo quản trị viên.
      </Notice>
      {canAccess(role, "/quan-tri/doanh-nghiep") ? <PendingRemoval /> : null}
      {RETENTION_GROUPS.map((group) => (
        <section key={group.title} className="space-y-2">
          <div>
            <h2 className="text-base">{group.title}</h2>
            <p className="text-sm text-muted">{group.hint}</p>
          </div>
          {group.rules.map((rule) => (
            <RuleCard key={rule.title} rule={rule} />
          ))}
        </section>
      ))}
      <BulletCard title="Không bao giờ tự xóa" items={KEPT_ITEMS} />
      <BulletCard title="Chỉ mất khi có người bấm xóa" items={MANUAL_REMOVALS} />
      <section className="space-y-2">
        <div>
          <h2 className="text-base">Dữ liệu kỹ thuật</h2>
          <p className="text-sm text-muted">
            Không ảnh hưởng tới hồ sơ khách hàng hay nội dung website.
          </p>
        </div>
        <Card className="divide-y divide-border">
          {TECHNICAL_RULES.map((rule) => (
            <div key={rule.title} className="space-y-0.5 p-4 text-sm">
              <p className="font-semibold">{rule.title}</p>
              <p className="text-muted">{rule.when}</p>
            </div>
          ))}
        </Card>
      </section>
      <section className="space-y-2 text-sm text-muted">
        <p>
          Việc dọn chạy theo lịch nên dữ liệu có thể còn thêm một thời gian ngắn
          sau hạn.
        </p>
        <p>
          Tệp của dữ liệu đã dọn còn nằm trên máy chủ thêm{" "}
          {RETENTION.removedFileDays} ngày rồi mới xóa hẳn. Nếu thật sự cần một
          tệp, báo bộ phận kỹ thuật ngay trong thời gian này. Cách này chỉ lấy
          lại được tệp, không đưa hồ sơ đã xóa trở lại danh sách.
        </p>
        <p>
          Trang này nói về dữ liệu của hệ thống mới. Báo cáo tạo trên website
          công khai hiện vẫn lưu ở Google Drive, theo quy định cũ, cho tới khi
          website được chuyển sang hệ thống mới.
        </p>
      </section>
    </div>
  );
}
