import { Badge } from "@/features/backoffice/components/badge";

import type { ReleaseAsset, ReleaseDetail } from "../types";

export function StudyPreview({ detail }: { detail: ReleaseDetail }) {
  const assets = new Map<string, ReleaseAsset>(detail.assets.map((asset) => [asset.code, asset]));
  return (
    <section aria-labelledby="study-preview-title" className="space-y-3 rounded-card border border-border bg-surface p-4">
      <div>
        <h2 id="study-preview-title" className="text-base font-semibold">
          Học viên sẽ học gì ở từng cấp
        </h2>
        <p className="text-sm text-muted">
          Danh sách này giống với những gì học viên thấy ở mục “Khóa học của tôi”: video bắt buộc chung, rồi các học liệu mà câu hỏi của cấp đó yêu cầu.
        </p>
      </div>
      <div className="space-y-3">
        {detail.studyByLevel.map((item) => {
          const open = detail.config.openLevels.includes(item.level);
          return (
            <div key={item.level} className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold">
                  Level {item.level}: {item.codes.length} học liệu
                </h3>
                <Badge tone={open ? "green" : "gray"}>{open ? "Đang mở" : "Chưa mở"}</Badge>
              </div>
              <ul className="flex flex-wrap gap-1.5">
                {item.codes.map((code) => {
                  const asset = assets.get(code);
                  const shared = detail.config.mandatoryVideos.includes(code);
                  const problem = asset === undefined ? "không tồn tại" : !asset.hasFile ? "chưa có tệp" : null;
                  return (
                    <li
                      key={code}
                      className={
                        problem
                          ? "rounded-card border border-danger-600 px-2 py-1 text-xs"
                          : "rounded-card border border-border px-2 py-1 text-xs"
                      }
                    >
                      <span className="font-semibold">{code}</span>
                      {asset ? ` · ${asset.title}` : ""}
                      <span className="text-muted">{shared ? " · video chung" : " · từ câu hỏi"}</span>
                      {problem ? <span className="text-danger-600">{` · ${problem}`}</span> : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
