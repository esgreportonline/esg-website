"use client";

import { FEEDBACK_RATINGS, inviteFeedbackFormSchema } from "@esg/shared";
import { CheckCircle2, Loader2, Send, Star } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { Button, Card, Container, Field, Textarea } from "@/components/ui";
import { useT } from "@/features/locale";

import {
  SubmitContactError,
  inspectFeedbackInvite,
  submitInviteFeedback,
} from "../services/submit-contact";

interface InviteFeedbackFormProps {
  token: string;
}

type InviteState = "checking" | "valid" | "invalid";

export function InviteFeedbackForm({ token }: InviteFeedbackFormProps) {
  const t = useT();
  const [state, setState] = useState<InviteState>("checking");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<{ rating?: string; comment?: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void inspectFeedbackInvite(token).then((valid) => {
      if (active) {
        setState(valid ? "valid" : "invalid");
      }
    });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }
    setSubmitError(null);
    const parsed = inviteFeedbackFormSchema.safeParse({ rating, comment });
    if (!parsed.success) {
      const next: { rating?: string; comment?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === "rating" || key === "comment") && !(key in next)) {
          next[key] = issue.message;
        }
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setIsSubmitting(true);
    try {
      await submitInviteFeedback(token, { rating, comment });
      setIsDone(true);
    } catch (error) {
      setSubmitError(
        t(
          error instanceof SubmitContactError
            ? error.message
            : "Không gửi được ý kiến. Vui lòng thử lại sau.",
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main>
      <Container className="py-8">
        <Card className="mx-auto max-w-xl p-5">
          <h1 className="text-xl">{t("Góp ý về trải nghiệm sử dụng")}</h1>
          {state === "checking" ? (
            <p className="mt-3 text-sm text-muted">{t("Đang kiểm tra liên kết...")}</p>
          ) : null}
          {state === "invalid" ? (
            <p role="alert" className="mt-3 text-sm text-danger-600">
              {t("Liên kết góp ý không hợp lệ hoặc đã được sử dụng.")}
            </p>
          ) : null}
          {state === "valid" && isDone ? (
            <div role="status" className="mt-3 flex items-start gap-2.5 text-sm">
              <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-600" />
              <p className="text-muted">{t("Xin cảm ơn ý kiến đóng góp của bạn.")}</p>
            </div>
          ) : null}
          {state === "valid" && !isDone ? (
            <form onSubmit={handleSubmit} noValidate className="mt-3 space-y-4">
              <Field
                label={t("Mức độ hài lòng")}
                htmlFor="invite-rating-1"
                error={errors.rating ? t(errors.rating) : undefined}
              >
                <div role="radiogroup" aria-label={t("Mức độ hài lòng")} className="flex gap-1">
                  {FEEDBACK_RATINGS.map((value) => (
                    <button
                      key={value}
                      id={`invite-rating-${value}`}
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
                htmlFor="invite-comment"
                error={errors.comment ? t(errors.comment) : undefined}
              >
                <Textarea
                  id="invite-comment"
                  rows={4}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder={t("Bạn thấy công cụ cần cải thiện điều gì?")}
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
          ) : null}
        </Card>
      </Container>
    </main>
  );
}
