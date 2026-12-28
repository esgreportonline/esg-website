"use client";

import type { EvidenceReview } from "@esg/shared";
import { CircleAlert, CircleCheck, CircleHelp, Loader2, RefreshCw } from "lucide-react";

import { useT } from "@/features/locale";

import { REVIEW_REASON_TEXT, canRecheck } from "../lib/review-text";

interface EvidenceReviewBadgeProps {
  review: EvidenceReview;
  rechecking: boolean;
  onRecheck: () => void;
}

export function EvidenceReviewBadge({ review, rechecking, onRecheck }: EvidenceReviewBadgeProps) {
  const t = useT();

  if (review.status === "pending" || rechecking) {
    return (
      <p role="status" className="flex items-center gap-1.5 text-xs text-subtle">
        <Loader2 aria-hidden className="size-3.5 animate-spin" />
        {t("AI đang kiểm tra tệp...")}
      </p>
    );
  }

  if (review.status === "valid") {
    return (
      <p className="flex items-center gap-1.5 text-xs text-primary-700">
        <CircleCheck aria-hidden className="size-3.5 shrink-0" />
        {t("AI kiểm tra sơ bộ: tệp có vẻ phù hợp.")}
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
    return (
      <div className="space-y-1">
        <p className="flex items-start gap-1.5 text-xs text-danger-600">
          <CircleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {t("AI thấy tệp này chưa phù hợp.")} {reason}
          </span>
        </p>
        <p className="pl-5 text-xs text-subtle">
          {t("Tệp này sẽ không được đưa vào báo cáo. Bạn có thể thay bằng tệp khác.")}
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
