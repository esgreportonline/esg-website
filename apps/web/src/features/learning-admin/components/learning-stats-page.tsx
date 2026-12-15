"use client";

import { LoadError, Loading } from "@/features/backoffice/components/states";
import { PageHeader } from "@/features/backoffice/components/page-header";
import { formatDateTime } from "@/features/backoffice/lib/dates";
import { useResource } from "@/features/backoffice/lib/use-resource";

import type { LearningStatsData } from "../types";

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-control border border-border bg-surface p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-xl font-semibold">{value}</dd>
    </div>
  );
}

export function LearningStatsPage() {
  const resource = useResource<LearningStatsData>("/admin/learning/stats");
  const data = resource.data;
  const maxDay = Math.max(1, ...(data?.issuedByDay.map((item) => item.total) ?? [1]));
  return (
    <div className="space-y-6">
      <PageHeader title="Thống kê học tập" description="Số liệu tính trực tiếp từ dữ liệu hiện có, không gồm thông tin cá nhân." />
      {resource.error ? <LoadError error={resource.error} onRetry={resource.reload} /> : null}
      {resource.loading && !data ? <Loading rows={4} /> : null}
      {data ? (
        <>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">Theo cấp</h2>
            <div className="overflow-x-auto rounded-control border border-border">
              <table className="w-full min-w-170 text-left text-sm">
                <thead className="bg-surface-muted text-xs text-muted">
                  <tr>
                    <th className="p-2 font-medium">Cấp</th>
                    <th className="p-2 font-medium">Ghi danh</th>
                    <th className="p-2 font-medium">Lượt thi</th>
                    <th className="p-2 font-medium">Đạt lý thuyết</th>
                    <th className="p-2 font-medium">Tỉ lệ đạt</th>
                    <th className="p-2 font-medium">Điểm TB</th>
                    <th className="p-2 font-medium">Đã cấp</th>
                    <th className="p-2 font-medium">Thu hồi</th>
                  </tr>
                </thead>
                <tbody>
                  {data.levels.map((row) => (
                    <tr key={row.level} className="border-t border-border">
                      <td className="p-2 font-medium">
                        Level {row.level} · {row.levelName}
                      </td>
                      <td className="p-2">{row.enrollments}</td>
                      <td className="p-2">{row.attempts}</td>
                      <td className="p-2">{row.passedTheory}</td>
                      <td className="p-2">{row.passRate === null ? "-" : `${row.passRate}%`}</td>
                      <td className="p-2">{row.averageScore ?? "-"}</td>
                      <td className="p-2">{row.issued}</td>
                      <td className="p-2">{row.revoked}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">Bài thực hành</h2>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Stat label="Chờ chấm" value={data.practice.submitted} />
              <Stat label="Cần chỉnh sửa" value={data.practice.revision} />
              <Stat label="Đã duyệt" value={data.practice.approved} />
              <Stat label="Chưa đạt" value={data.practice.rejected} />
              <Stat
                label="Thời gian chấm TB"
                value={data.practice.averageReviewHours === null ? "-" : `${data.practice.averageReviewHours} giờ`}
              />
              <Stat
                label="Bài chờ lâu nhất"
                value={data.practice.oldestWaitingAt === null ? "-" : formatDateTime(data.practice.oldestWaitingAt)}
              />
            </dl>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">Chứng nhận cấp trong 30 ngày qua</h2>
            {data.issuedByDay.length === 0 ? (
              <p className="text-sm text-muted">Chưa có chứng nhận nào được cấp trong 30 ngày qua.</p>
            ) : (
              <ul className="space-y-1">
                {data.issuedByDay.map((item) => (
                  <li key={item.day} className="flex items-center gap-3 text-sm">
                    <span className="w-24 shrink-0 text-muted">{item.day}</span>
                    <span
                      aria-hidden
                      className="h-3 rounded-full bg-primary-600"
                      style={{ width: `${Math.max(4, (item.total / maxDay) * 70)}%` }}
                    />
                    <span className="font-medium">{item.total}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
