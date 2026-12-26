"use client";

import { EVIDENCE_AI_LIMITS, type AdminSettingsView } from "@esg/shared";
import { useState } from "react";
import type { FormEvent } from "react";

import { Button, Card, Field, Input, Switch } from "@/components/ui";

import { errorMessage, sendJson } from "../../lib/api";
import { useResource } from "../../lib/use-resource";
import { useUnsavedWarning } from "../../lib/use-unsaved-warning";
import { LoadError, Loading } from "../states";
import { useNotify } from "../toast";

function toForm(settings: AdminSettingsView) {
  return {
    enabled: settings.evidenceAiEnabled,
    daily: String(settings.evidenceAiDailyLimit),
    user: String(settings.evidenceAiUserDailyLimit),
  };
}

function limitError(value: string, max: number): string | undefined {
  if (value === "") {
    return undefined;
  }
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= max
    ? undefined
    : `Nhập số nguyên từ 0 đến ${max.toLocaleString("vi-VN")}.`;
}

function EvidenceAiForm({
  settings,
  onSaved,
}: {
  settings: AdminSettingsView;
  onSaved: (next: AdminSettingsView) => void;
}) {
  const notify = useNotify();
  const [saved, setSaved] = useState(() => toForm(settings));
  const [form, setForm] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const dailyError = limitError(form.daily, EVIDENCE_AI_LIMITS.daily);
  const userError = limitError(form.user, EVIDENCE_AI_LIMITS.user);
  const dirty =
    form.enabled !== saved.enabled ||
    form.daily !== saved.daily ||
    form.user !== saved.user;
  useUnsavedWarning(dirty);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !dirty || dailyError || userError) {
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      const next = await sendJson<AdminSettingsView>(
        "PATCH",
        "/admin/settings",
        {
          ...(form.enabled === saved.enabled
            ? {}
            : { evidenceAiEnabled: form.enabled }),
          ...(form.daily === saved.daily
            ? {}
            : {
                evidenceAiDailyLimit:
                  form.daily === "" ? null : Number(form.daily),
              }),
          ...(form.user === saved.user
            ? {}
            : {
                evidenceAiUserDailyLimit:
                  form.user === "" ? null : Number(form.user),
              }),
        },
      );
      setSaved(toForm(next));
      setForm(toForm(next));
      onSaved(next);
      notify("Đã lưu cài đặt AI kiểm tra minh chứng.");
    } catch (caught) {
      setError(errorMessage(caught, "Không lưu được cài đặt."));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <Switch
        id="setting-evidence-ai"
        checked={form.enabled}
        onChange={(enabled) => setForm({ ...form, enabled })}
        label="Bật AI kiểm tra tệp minh chứng"
        description="Tắt thì tệp mới tải lên ghi là chưa kiểm tra và vẫn vào báo cáo. Cần khóa Gemini trên máy chủ mới chạy được."
      />
      <Field
        label="Số tệp kiểm tra tối đa mỗi 24 giờ, toàn hệ thống"
        htmlFor="setting-evidence-daily"
        hint={`Nhập 0 để tạm dừng. Để trống để dùng mặc định (${settings.defaults.evidenceAiDailyLimit}).`}
        error={dailyError}
      >
        <Input
          id="setting-evidence-daily"
          type="number"
          min={0}
          max={EVIDENCE_AI_LIMITS.daily}
          className="max-w-40"
          value={form.daily}
          aria-invalid={Boolean(dailyError)}
          onChange={(event) => setForm({ ...form, daily: event.target.value })}
        />
      </Field>
      <Field
        label="Số tệp kiểm tra tối đa mỗi 24 giờ, mỗi người"
        htmlFor="setting-evidence-user"
        hint={`Để trống để dùng mặc định (${settings.defaults.evidenceAiUserDailyLimit}). Hết hạn mức thì tệp ghi chưa kiểm tra, không chặn báo cáo.`}
        error={userError}
      >
        <Input
          id="setting-evidence-user"
          type="number"
          min={0}
          max={EVIDENCE_AI_LIMITS.user}
          className="max-w-40"
          value={form.user}
          aria-invalid={Boolean(userError)}
          onChange={(event) => setForm({ ...form, user: event.target.value })}
        />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-danger-600">
          {error}
        </p>
      ) : null}
      <Button
        type="submit"
        loading={isSaving}
        disabled={!dirty || Boolean(dailyError) || Boolean(userError)}
      >
        Lưu cài đặt AI
      </Button>
    </form>
  );
}

export function EvidenceAiCard() {
  const resource = useResource<AdminSettingsView>("/admin/settings");
  return (
    <section className="space-y-2">
      <h2 className="text-base">AI kiểm tra minh chứng</h2>
      {resource.error ? (
        <LoadError error={resource.error} onRetry={resource.reload} />
      ) : null}
      {resource.data ? (
        <Card className="max-w-2xl p-5">
          <EvidenceAiForm settings={resource.data} onSaved={resource.replace} />
        </Card>
      ) : resource.loading ? (
        <Loading rows={3} />
      ) : null}
    </section>
  );
}
