"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";

import { Button, Field, Input, Modal } from "@/components/ui";
import { useLocalePath, useT } from "@/features/locale";
import { ApiError } from "@/lib/api-client";

import { examPath } from "../constants";
import { startExam } from "../services/learning.service";
import type { CourseView } from "../types";

export function ExamStartDialog({ course, onClose }: { course: CourseView; onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const localePath = useLocalePath();
  const [name, setName] = useState(course.displayName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const attempt = await startExam({ enrollmentId: course.enrollmentId, displayName: name });
      router.push(localePath(examPath(attempt.id)));
    } catch (caught) {
      setError(
        caught instanceof ApiError && caught.status === 400
          ? t("Họ tên chưa hợp lệ. Dùng chữ cái, khoảng trắng, dấu chấm, gạch nối, 2 đến 80 ký tự.")
          : caught instanceof ApiError && caught.status === 409
            ? t("Hiện chưa thể bắt đầu bài thi. Hãy tải lại trang để xem trạng thái mới.")
            : t("Không bắt đầu được bài thi. Vui lòng thử lại."),
      );
      setBusy(false);
    }
  }

  return (
    <Modal title={t("Bắt đầu bài thi")} onClose={onClose} dismissible={!busy} size="sm">
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        <Field
          label={t("Họ tên in trên chứng nhận")}
          htmlFor="exam-name"
          required
          hint={t("Kiểm tra kỹ: chứng nhận sẽ in đúng họ tên này.")}
        >
          <Input id="exam-name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
        </Field>
        <p className="text-sm text-muted">
          {t("Đồng hồ bắt đầu chạy ngay khi bạn bấm bắt đầu. Bài làm được tự lưu và tự nộp khi hết giờ.")}
        </p>
        {error ? (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t("Đóng")}
          </Button>
          <Button type="submit" loading={busy} disabled={name.trim().length < 2}>
            {t("Bắt đầu thi")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
