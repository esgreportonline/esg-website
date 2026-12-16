"use client";

import { useState } from "react";
import type { FormEvent } from "react";

import { Button, Card, Field, Input } from "@/components/ui";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendJson } from "@/features/backoffice/lib/api";

import type { MatrixRow, ReleaseConfig } from "../types";

const LEVELS = [1, 2, 3, 4, 5] as const;
const EMPTY_ROW = { esg: "0", platform: "0", minutes: "30", note: "" };

interface Draft {
  openLevels: number[];
  overall: string;
  platform: string;
  share: string;
  cooldown: string;
  readSeconds: string;
  coverage: string;
  speed: string;
  matrix: Record<string, { esg: string; platform: string; minutes: string; note: string }>;
}

function percent(value: number): string {
  return String(Math.round(value * 1000) / 10);
}

function toDraft(config: ReleaseConfig): Draft {
  const matrix: Draft["matrix"] = {};
  for (const level of LEVELS) {
    const row = config.matrix[String(level)];
    matrix[String(level)] = {
      esg: String(row?.esg ?? 0),
      platform: String(row?.platform ?? 0),
      minutes: String(row?.minutes ?? 30),
      note: row?.note ?? "",
    };
  }
  return {
    openLevels: [...config.openLevels],
    overall: percent(config.overallPassRate),
    platform: percent(config.platformPassRate),
    share: percent(config.platformScoreShare),
    cooldown: String(config.retryCooldownHours),
    readSeconds: String(config.readActiveSeconds),
    coverage: percent(config.videoCoverageRatio),
    speed: String(config.videoMaxSpeed),
    matrix,
  };
}

function whole(value: string): number {
  return Number(value.trim() === "" ? Number.NaN : value);
}

export function ReleaseConfigTab({
  releaseId,
  config,
  editable,
  onChanged,
}: {
  releaseId: string;
  config: ReleaseConfig;
  editable: boolean;
  onChanged: () => void;
}) {
  const notify = useNotify();
  const [draft, setDraft] = useState<Draft>(() => toDraft(config));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const patch = (value: Partial<Draft>): void => setDraft((current) => ({ ...current, ...value }));

  function toggleLevel(level: number) {
    patch({
      openLevels: draft.openLevels.includes(level)
        ? draft.openLevels.filter((item) => item !== level)
        : [...draft.openLevels, level].sort((a, b) => a - b),
    });
  }

  function setRow(level: number, value: Partial<Draft["matrix"][string]>) {
    patch({ matrix: { ...draft.matrix, [String(level)]: { ...(draft.matrix[String(level)] ?? EMPTY_ROW), ...value } } });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    if (draft.openLevels.length === 0) {
      setError("Hãy mở ít nhất một cấp.");
      return;
    }
    const matrix: Record<string, MatrixRow> = {};
    for (const level of LEVELS) {
      const row = draft.matrix[String(level)] ?? EMPTY_ROW;
      const esg = whole(row.esg);
      const platform = whole(row.platform);
      const minutes = whole(row.minutes);
      if (![esg, platform, minutes].every((value) => Number.isInteger(value) && value >= 0) || minutes < 1 || esg + platform < 1) {
        setError(`Level ${level}: số câu và số phút phải là số nguyên hợp lệ.`);
        return;
      }
      matrix[String(level)] = { esg, platform, total: esg + platform, minutes, note: row.note.trim() };
    }
    const overall = whole(draft.overall) / 100;
    const platform = whole(draft.platform) / 100;
    const share = whole(draft.share) / 100;
    const coverage = whole(draft.coverage) / 100;
    const speed = whole(draft.speed);
    const cooldown = whole(draft.cooldown);
    const readSeconds = whole(draft.readSeconds);
    if (![overall, platform, share, coverage, speed, cooldown, readSeconds].every((value) => Number.isFinite(value))) {
      setError("Hãy nhập đủ các ngưỡng bằng số.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await sendJson("PATCH", `/admin/learning/releases/${releaseId}/config`, {
        openLevels: draft.openLevels,
        overallPassRate: overall,
        platformPassRate: platform,
        platformScoreShare: share,
        videoCoverageRatio: coverage,
        videoMaxSpeed: speed,
        retryCooldownHours: cooldown,
        readActiveSeconds: readSeconds,
        matrix,
      });
      notify("Đã lưu cấu hình.");
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught, "Không lưu được cấu hình."));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      <fieldset disabled={!editable || busy} className="min-w-0 space-y-4 border-0 p-0">
        <Card className="space-y-3 p-4">
          <h2 className="text-base text-primary-800">Cấp học viên được đăng ký học và thi</h2>
          <p className="text-sm text-muted">
            Tick cấp nào thì học viên đăng ký, học và thi được cấp đó. Học viên tự chọn cấp, không cần đạt cấp trước. Cấp chưa tick hiện nút “Sắp mở” và chưa đăng ký được. Từ Level 2 trở lên phải có bài thực hành ở thẻ Thực hành thì mới xuất bản được.
          </p>
          <div className="flex flex-wrap gap-3">
            {LEVELS.map((level) => (
              <label key={level} className="flex min-h-10 items-center gap-2 rounded-control border border-border px-3 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary-700"
                  checked={draft.openLevels.includes(level)}
                  onChange={() => toggleLevel(level)}
                />
                Level {level}
              </label>
            ))}
          </div>
        </Card>
        <Card className="space-y-3 p-4">
          <h2 className="text-base text-primary-800">Điều kiện đạt và thi lại</h2>
          <p className="text-sm text-muted">Điểm trắc nghiệm tính theo %. Học viên phải đạt cả điểm tổng và điểm phần “cách dùng nền tảng” thì mới đạt bài thi.</p>
          <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Điểm đạt cả bài thi (%)" htmlFor="c-overall" hint="Điểm toàn bài từ mức này trở lên mới đạt. Ví dụ 80.">
              <Input id="c-overall" type="number" min={50} max={100} step="0.1" value={draft.overall} onChange={(event) => patch({ overall: event.target.value })} />
            </Field>
            <Field label="Điểm đạt phần cách dùng nền tảng (%)" htmlFor="c-platform" hint="Riêng các câu hỏi về cách dùng ESG Report Online cũng phải đạt mức này. Điểm câu ESG không bù được.">
              <Input id="c-platform" type="number" min={50} max={100} step="0.1" value={draft.platform} onChange={(event) => patch({ platform: event.target.value })} />
            </Field>
            <Field label="Phần câu cách dùng nền tảng chiếm bao nhiêu % điểm" htmlFor="c-share" hint="Ví dụ 20 nghĩa là các câu này chiếm 20% tổng điểm bài thi.">
              <Input id="c-share" type="number" min={0} max={50} step="0.1" value={draft.share} onChange={(event) => patch({ share: event.target.value })} />
            </Field>
            <Field label="Thi không đạt, chờ bao lâu mới thi lại (giờ)" htmlFor="c-cooldown" hint="Nhập 0 nếu cho thi lại ngay.">
              <Input id="c-cooldown" type="number" min={0} max={720} value={draft.cooldown} onChange={(event) => patch({ cooldown: event.target.value })} />
            </Field>
            <Field label="Phải xem mỗi ảnh học liệu ít nhất (giây)" htmlFor="c-read" hint="Chỉ tính lúc học viên đang mở trang, không tính khi chuyển tab.">
              <Input id="c-read" type="number" min={0} max={600} value={draft.readSeconds} onChange={(event) => patch({ readSeconds: event.target.value })} />
            </Field>
            <Field label="Phải xem bao nhiêu % mỗi video" htmlFor="c-coverage" hint="100 nghĩa là phải xem hết, tua qua không được tính.">
              <Input id="c-coverage" type="number" min={50} max={100} value={draft.coverage} onChange={(event) => patch({ coverage: event.target.value })} />
            </Field>
            <Field label="Tốc độ xem video nhanh nhất (lần)" htmlFor="c-speed" hint="1 nghĩa là không cho xem nhanh hơn tốc độ thường.">
              <Input id="c-speed" type="number" min={1} max={2} step="0.25" value={draft.speed} onChange={(event) => patch({ speed: event.target.value })} />
            </Field>
          </div>
        </Card>
        <Card className="space-y-3 p-4">
          <h2 className="text-base text-primary-800">Cấu trúc đề thi của từng cấp</h2>
          <p className="text-sm text-muted">
            Mỗi lần thi, hệ thống bốc ngẫu nhiên đúng số câu ở đây từ ngân hàng câu hỏi của cấp đó. Câu ESG là kiến thức ESG; câu nền tảng là cách dùng ESG Report Online. Cột “Tổng” tự cộng.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-170 text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="py-1 pr-3 font-medium">Cấp</th>
                  <th className="py-1 pr-3 font-medium">Số câu ESG</th>
                  <th className="py-1 pr-3 font-medium">Số câu nền tảng</th>
                  <th className="py-1 pr-3 font-medium">Tổng</th>
                  <th className="py-1 pr-3 font-medium">Thời gian làm bài (phút)</th>
                  <th className="py-1 font-medium">Ghi chú nội bộ</th>
                </tr>
              </thead>
              <tbody>
                {LEVELS.map((level) => {
                  const row = draft.matrix[String(level)] ?? EMPTY_ROW;
                  return (
                    <tr key={level}>
                      <td className="whitespace-nowrap py-1 pr-3 font-semibold">Level {level}</td>
                      <td className="py-1 pr-3">
                        <Input aria-label={`Level ${level}: câu ESG`} type="number" min={0} value={row.esg} onChange={(event) => setRow(level, { esg: event.target.value })} />
                      </td>
                      <td className="py-1 pr-3">
                        <Input aria-label={`Level ${level}: câu nền tảng`} type="number" min={0} value={row.platform} onChange={(event) => setRow(level, { platform: event.target.value })} />
                      </td>
                      <td className="py-1 pr-3 tabular-nums">{(Number(row.esg) || 0) + (Number(row.platform) || 0)}</td>
                      <td className="py-1 pr-3">
                        <Input aria-label={`Level ${level}: phút làm bài`} type="number" min={1} value={row.minutes} onChange={(event) => setRow(level, { minutes: event.target.value })} />
                      </td>
                      <td className="py-1">
                        <Input aria-label={`Level ${level}: ghi chú nội bộ`} placeholder="Chỉ quản trị viên thấy" value={row.note} maxLength={300} onChange={(event) => setRow(level, { note: event.target.value })} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-subtle">Ghi chú nội bộ chỉ để quản trị viên nhớ, học viên không thấy và không ảnh hưởng cách chấm. Level 4: trong số câu ESG, 4 câu lấy theo ngành học viên đã chọn, phần còn lại là câu chung.</p>
        </Card>
      </fieldset>
      {error ? (
        <p role="alert" className="text-sm text-danger-600">
          {error}
        </p>
      ) : null}
      {editable ? (
        <div className="flex justify-end">
          <Button type="submit" loading={busy}>
            Lưu cấu hình
          </Button>
        </div>
      ) : null}
    </form>
  );
}
