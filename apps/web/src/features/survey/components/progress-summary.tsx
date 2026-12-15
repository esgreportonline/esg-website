import { HowItWorksButton } from "@/features/how-it-works";
import { useLocale, useT } from "@/features/locale";
import type { Locale, TFunction } from "@/features/locale";

import { formatSavedAt } from "../lib/format-saved-at";
import { Button } from "@/components/ui";

const SAMPLE_REPORT_URL = "/samples/THEGIOIROBOT_ESG.pdf";
const SAMPLE_REPORT_FILENAME = "THEGIOIROBOT_ESG.pdf";

interface ProgressSummaryProps {
  completed: number;
  total: number;
  savedAt: string | null;
  isDirty: boolean;
  saveFailed: boolean;
}

function getStatus(
  {
    savedAt,
    isDirty,
    saveFailed,
  }: Pick<ProgressSummaryProps, "savedAt" | "isDirty" | "saveFailed">,
  t: TFunction,
  locale: Locale,
): string {
  if (saveFailed) {
    return t("Không lưu được");
  }
  if (isDirty) {
    return t("Chưa lưu");
  }
  if (savedAt !== null) {
    return t("Đã lưu lúc {time}", { time: formatSavedAt(savedAt, locale) });
  }
  return t("Chưa có bản nháp");
}

export function ProgressSummary(props: ProgressSummaryProps) {
  const { completed, total, saveFailed } = props;
  const t = useT();
  const locale = useLocale();
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
  return (
    <div className="w-full shrink-0 md:w-72">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <p
          role="status"
          className={saveFailed ? "font-medium text-danger-600" : "text-muted"}
        >
          {t("Hồ sơ đang soạn")} · {getStatus(props, t, locale)}
        </p>
        <p className="shrink-0 text-muted">
          <span className="font-semibold text-foreground">{completed}</span> /{" "}
          {t("{total} câu", { total })}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label={t("Tiến độ hoàn thành")}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={completed}
        className="mt-2 mb-2 h-2 w-full overflow-hidden bg-surface-muted"
      >
        <div
          className="h-full bg-primary-600"
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="primary"
          onClick={() => {
            const link = document.createElement("a");
            link.href = SAMPLE_REPORT_URL;
            link.download = SAMPLE_REPORT_FILENAME;
            link.click();
          }}
        >
          {t("Mẫu báo cáo")}
        </Button>
        <HowItWorksButton />
      </div>
    </div>
  );
}
