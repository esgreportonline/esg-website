"use client";

import { FEEDBACK_INVITE_DELAY_DAYS, FEEDBACK_RATINGS, feedbackSchema } from "@esg/shared";
import { CheckCircle2, Loader2, Send, Star } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";

import { Button, Card, Field, Input, Textarea } from "@/components/ui";
import { useT } from "@/features/locale";

import { SubmitContactError, submitFeedback } from "../services/submit-contact";

interface FeedbackErrors {
  rating?: string;
  comment?: string;
  email?: string;
}

export function FeedbackCard() {
  const t = useT();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<FeedbackErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }
    setSubmitError(null);

    const parsed = feedbackSchema.safeParse({ rating, comment, email });
    if (!parsed.success) {
      const next: FeedbackErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (
          (key === "rating" || key === "comment" || key === "email") &&
          !(key in next)
        ) {
          next[key] = issue.message;
        }
      }
      setErrors(next);
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    try {
      await submitFeedback({ rating, comment, email });
      setIsDone(true);
    } catch (error) {
      setSubmitError(
        error instanceof SubmitContactError
          ? t(error.message)
          : t("Không gửi được ý kiến. Vui lòng thử lại sau."),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="mt-6 p-5">
      <h2 className="text-base">{t("Góp ý để chúng tôi cải thiện")}</h2>
      {isDone ? (
        <div role="status" className="mt-3 flex items-start gap-2.5 text-sm">
          <CheckCircle2
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-primary-600"
          />
          <p className="text-muted">{t("Xin cảm ơn ý kiến đóng góp của bạn.")}</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-3 space-y-4">
          <Field
            label={t("Mức độ hài lòng")}
            htmlFor="feedback-rating-1"
            error={errors.rating ? t(errors.rating) : undefined}
          >
            <div role="radiogroup" aria-label={t("Mức độ hài lòng")} className="flex gap-1">
              {FEEDBACK_RATINGS.map((value) => (
                <button
                  key={value}
                  id={`feedback-rating-${value}`}
                  type="button"
                  role="radio"
                  aria-checked={rating === value}
                  aria-label={t("{count} sao", { count: value })}
                  onClick={() => {
                    setRating(value);
                    setErrors((current) => ({ ...current, rating: undefined }));
                  }}
                  className="rounded p-1"
                >
                  <Star
                    aria-hidden
                    className={
                      value <= rating
                        ? "size-6 fill-amber-400 text-amber-500"
                        : "size-6 text-muted"
                    }
                  />
                </button>
              ))}
            </div>
          </Field>
          <Field
            label={t("Ý kiến của bạn")}
            htmlFor="feedback-comment"
            error={errors.comment ? t(errors.comment) : undefined}
          >
            <Textarea
              id="feedback-comment"
              rows={3}
              value={comment}
              onChange={(event) => {
                setComment(event.target.value);
                setErrors((current) => ({ ...current, comment: undefined }));
              }}
              placeholder={t("Bạn thấy công cụ cần cải thiện điều gì?")}
              aria-invalid={Boolean(errors.comment)}
              aria-describedby={
                errors.comment ? "feedback-comment-error" : undefined
              }
            />
          </Field>
          <Field
            label={t("Email (không bắt buộc)")}
            htmlFor="feedback-email"
            hint={t(
              "Nếu để lại email, khoảng {days} ngày sau chúng tôi sẽ gửi email xin bạn góp ý về trải nghiệm sử dụng.",
              { days: FEEDBACK_INVITE_DELAY_DAYS },
            )}
            error={errors.email ? t(errors.email) : undefined}
          >
            <Input
              id="feedback-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setErrors((current) => ({ ...current, email: undefined }));
              }}
              placeholder={t("Nhập email của bạn")}
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={
                errors.email ? "feedback-email-error" : "feedback-email-hint"
              }
            />
          </Field>
          {submitError ? (
            <p role="alert" className="text-sm text-danger-600">
              {submitError}
            </p>
          ) : null}
          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={isSubmitting}
              leadingIcon={
                isSubmitting ? (
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                ) : (
                  <Send aria-hidden className="size-4" />
                )
              }
            >
              {isSubmitting ? t("Đang gửi...") : t("Gửi góp ý")}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
