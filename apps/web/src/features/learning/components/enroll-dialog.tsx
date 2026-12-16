"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { Button, Field, Input, Modal, Select } from "@/components/ui";
import { EmailOtpForm } from "@/features/account";
import { useLocalePath, useT } from "@/features/locale";
import { ApiError } from "@/lib/api-client";

import { INDUSTRY_LABELS, LEVEL_INFO, MY_COURSES_PATH } from "../constants";
import { enroll, fetchSignedIn } from "../services/learning.service";
import type { CatalogLevel, LearningIndustry } from "../types";

function enrollErrorMessage(caught: unknown, t: ReturnType<typeof useT>): string {
  if (!(caught instanceof ApiError)) {
    return t("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
  }
  if (caught.status === 400) {
    return t("Họ tên chưa hợp lệ. Dùng chữ cái, khoảng trắng, dấu chấm, gạch nối, 2 đến 80 ký tự.");
  }
  if (caught.status === 401) {
    return t("Phiên đăng nhập đã hết hạn. Hãy tải lại trang và xác nhận email lại.");
  }
  if (caught.status === 404) {
    return t("Hiện chưa có nội dung học nào được xuất bản.");
  }
  if (caught.status === 429) {
    return t("Bạn thao tác quá nhanh. Hãy chờ một lúc rồi thử lại.");
  }
  if (caught.status >= 500) {
    return t("Máy chủ đang gặp lỗi. Vui lòng thử lại sau.");
  }
  return t("Không ghi danh được. Vui lòng thử lại.");
}

export function EnrollDialog({ level, onClose }: { level: CatalogLevel; onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const localePath = useLocalePath();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState<LearningIndustry | "">(level.level === 4 ? "" : "general");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchSignedIn().then((value) => {
      if (active) {
        setSignedIn(value);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || industry === "") {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await enroll({ level: level.level, industry, displayName: name });
      router.push(localePath(MY_COURSES_PATH));
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        setSignedIn(false);
      }
      setError(enrollErrorMessage(caught, t));
      setBusy(false);
    }
  }

  const info = LEVEL_INFO[level.level];

  return (
    <Modal
      title={t("Bắt đầu Level {level}: {name}", { level: level.level, name: info?.name ?? "" })}
      onClose={onClose}
      dismissible={!busy}
      size="sm"
    >
      {signedIn === null ? null : !signedIn ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">{t("Xác nhận email để lưu tiến độ học của bạn.")}</p>
          <EmailOtpForm idPrefix="learning-enroll" required onVerified={async () => setSignedIn(true)} />
        </div>
      ) : (
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <Field
            label={t("Họ tên in trên chứng nhận")}
            htmlFor="learning-name"
            required
            hint={t("Nhập đúng như bạn muốn hiển thị, có thể có dấu hoặc chữ Hán. Bạn sẽ xác nhận lại trước khi cấp chứng nhận.")}
          >
            <Input
              id="learning-name"
              value={name}
              maxLength={80}
              autoComplete="name"
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          {level.level === 4 ? (
            <Field label={t("Ngành")} htmlFor="learning-industry" required>
              <Select
                id="learning-industry"
                value={industry}
                placeholder={t("Chọn ngành")}
                options={level.industries.map((value) => ({
                  value,
                  label: t(INDUSTRY_LABELS[value as Exclude<LearningIndustry, "general">]),
                }))}
                onChange={(event) => setIndustry(event.target.value as LearningIndustry)}
              />
            </Field>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-danger-600">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              {t("Đóng")}
            </Button>
            <Button type="submit" loading={busy} disabled={name.trim().length < 2 || industry === ""}>
              {t("Bắt đầu học")}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
