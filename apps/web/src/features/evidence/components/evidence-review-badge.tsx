"use client";

import type { EvidenceReview } from "@esg/shared";
import { CircleAlert, CircleCheck, CircleHelp, Loader2, RefreshCw } from "lucide-react";

import { useT } from "@/features/locale";

import { REVIEW_REASON_TEXT, canRecheck } from "../lib/review-text";

interface EvidenceReviewBadgeProps {
  review: EvidenceReview;
  rechecking: boolean;
  included: boolean;
  onRecheck: () => void;
  onInclude: (included: boolean) => void;
}

export function EvidenceReviewBadge({ review, rechecking, included, onRecheck, onInclude }: EvidenceReviewBadgeProps) {
  const t = useT();

  if (review.status === "pending" || rechecking) {
    return (
      <p role="status" className="flex items-center gap-1.5 text-xs text-subtle">
        <Loader2 aria-hidden className="size-3.5 animate-spin" />
        {t("Đang kiểm tra tệp...")}
      </p>
    );
  }

  if (review.status === "valid") {
    return (
      <p className="flex items-center gap-1.5 text-xs text-primary-700">
        <CircleCheck aria-hidden className="size-3.5 shrink-0" />
        {t("Đã kiểm tra: tệp phù hợp.")}
      </p>
    );
  }

  if (review.status === "unchecked" && review.reason === "awaiting_report") {
    return null;
  }

  const reason =
    review.reason === null || review.reason === "awaiting_report"
      ? null
      : t(REVIEW_REASON_TEXT[review.reason]);

  if (review.status === "invalid") {
    const locked = review.reason === "admin_rejected";
    return (
      <div className="space-y-1">
        <p className="flex items-start gap-1.5 text-xs text-danger-600">
          <CircleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {t("Tệp tải lên chưa hợp lệ.")} {reason}
          </span>
        </p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-5 text-xs text-subtle">
          <span>
            {included
              ? t("Tệp sẽ được đưa vào báo cáo.")
              : t("Tệp sẽ không được đưa vào báo cáo. Bạn có thể thay bằng tệp khác.")}
          </span>
          {locked ? null : (
            <button
              type="button"
              onClick={() => onInclude(!included)}
              className="rounded-md px-1.5 py-0.5 font-medium text-foreground hover:bg-surface-muted"
            >
              {included ? t("Hoàn tác") : t("Vẫn đưa vào báo cáo")}
            </button>
          )}
        </p>
      </div>
    );
  }

  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-subtle">
      <span className="flex items-center gap-1.5">
        <CircleHelp aria-hidden className="size-3.5 shrink-0" />
        {reason}
      </span>
      {canRecheck(review.reason) ? (
        <button
          type="button"
          onClick={onRecheck}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-foreground hover:bg-surface-muted"
        >
          <RefreshCw aria-hidden className="size-3" />
          {t("Kiểm tra lại")}
        </button>
      ) : null}
    </p>
  );
}
