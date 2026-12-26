"use client";

import {
  EVIDENCE_AI_LIMITS,
  EVIDENCE_AI_MODEL_PATTERN,
  type AdminSettingsView,
} from "@esg/shared";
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
    ip: String(settings.evidenceAiIpDailyLimit),
    spacing: String(settings.evidenceAiSpacingMs / 1000),
    models: settings.evidenceAiModels,
  };
}

function spacingError(value: string): string | undefined {
  if (value === "") {
    return undefined;
  }
  const number = Number(value);
  const max = EVIDENCE_AI_LIMITS.spacingMs.max / 1000;
  return Number.isFinite(number) && number >= 0 && number <= max
    ? undefined
    : `Nhập số giây từ 0 đến ${max}.`;
}

function modelError(
  value: string,
  models: readonly string[],
): string | undefined {
  if (value === "") {
    return undefined;
  }
  if (!EVIDENCE_AI_MODEL_PATTERN.test(value)) {
    return "Tên model chỉ gồm chữ thường, số, dấu chấm, gạch ngang và gạch dưới.";
  }
  if (models.includes(value)) {
    return "Model này đã có trong danh sách.";
  }
  if (models.length >= EVIDENCE_AI_LIMITS.maxModels) {
    return `Tối đa ${EVIDENCE_AI_LIMITS.maxModels} model.`;
  }
  return undefined;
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
  const [newModel, setNewModel] = useState("");

  const ipError = limitError(form.ip, EVIDENCE_AI_LIMITS.ip);
  const spacingFieldError = spacingError(form.spacing);
  const newModelError = modelError(newModel.trim(), form.models);
  const dailyError = limitError(form.daily, EVIDENCE_AI_LIMITS.daily);
  const userError = limitError(form.user, EVIDENCE_AI_LIMITS.user);
  const dirty =
    form.enabled !== saved.enabled ||
    form.daily !== saved.daily ||
    form.user !== saved.user ||
    form.ip !== saved.ip ||
    form.spacing !== saved.spacing ||
    form.models.join(",") !== saved.models.join(",");
  const invalid = Boolean(
    dailyError || userError || ipError || spacingFieldError,
  );
  useUnsavedWarning(dirty);

  function addModel() {
    const value = newModel.trim();
    if (value === "" || modelError(value, form.models)) {
      return;
    }
    setForm({ ...form, models: [...form.models, value] });
    setNewModel("");
  }

  function removeModel(index: number) {
    setForm({ ...form, models: form.models.filter((_, i) => i !== index) });
  }

  function moveModel(index: number, step: number) {
    const target = index + step;
    if (target < 0 || target >= form.models.length) {
      return;
    }
    const models = [...form.models];
    const [item] = models.splice(index, 1);
    if (item !== undefined) {
      models.splice(target, 0, item);
    }
    setForm({ ...form, models });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !dirty || invalid) {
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
          ...(form.ip === saved.ip
            ? {}
            : {
                evidenceAiIpDailyLimit:
                  form.ip === "" ? null : Number(form.ip),
              }),
          ...(form.spacing === saved.spacing
            ? {}
            : {
                evidenceAiSpacingMs:
                  form.spacing === ""
                    ? null
                    : Math.round(Number(form.spacing) * 1000),
              }),
          ...(form.models.join(",") === saved.models.join(",")
            ? {}
            : {
                evidenceAiModels:
                  form.models.length === 0 ? null : form.models,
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
        description="Tắt thì tệp ghi là chưa kiểm tra và vẫn vào báo cáo. AI chỉ chạy một lượt khi người dùng bấm tạo báo cáo. Cần khóa Gemini trên máy chủ mới chạy được."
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
        hint={`Để trống để dùng mặc định (${settings.defaults.evidenceAiUserDailyLimit}). Mỗi lần tạo báo cáo được giữ chỗ trọn bộ số tệp; không đủ thì không tệp nào được kiểm tra và báo cáo vẫn tạo được.`}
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
      <Field
        label="Số tệp kiểm tra tối đa mỗi 24 giờ, mỗi địa chỉ IP (người chưa đăng nhập)"
        htmlFor="setting-evidence-ip"
        hint={`Tính theo số tệp, không phải số báo cáo. Để trống để dùng mặc định (${settings.defaults.evidenceAiIpDailyLimit}).`}
        error={ipError}
      >
        <Input
          id="setting-evidence-ip"
          type="number"
          min={0}
          max={EVIDENCE_AI_LIMITS.ip}
          className="max-w-40"
          value={form.ip}
          aria-invalid={Boolean(ipError)}
          onChange={(event) => setForm({ ...form, ip: event.target.value })}
        />
      </Field>
      <Field
        label="Giãn cách giữa hai lần gọi cùng một model (giây)"
        htmlFor="setting-evidence-spacing"
        hint={`Giữ dưới giới hạn số lần gọi mỗi phút của Google. Gói miễn phí thường 15 lần mỗi phút, tức khoảng 4,5 giây. Để trống để dùng mặc định (${settings.defaults.evidenceAiSpacingMs / 1000}).`}
        error={spacingFieldError}
      >
        <Input
          id="setting-evidence-spacing"
          type="number"
          min={0}
          step={0.5}
          max={EVIDENCE_AI_LIMITS.spacingMs.max / 1000}
          className="max-w-40"
          value={form.spacing}
          aria-invalid={Boolean(spacingFieldError)}
          onChange={(event) =>
            setForm({ ...form, spacing: event.target.value })
          }
        />
      </Field>
      <Field
        label="Danh sách model AI, theo thứ tự ưu tiên"
        htmlFor="setting-evidence-model"
        hint={`Model đầu tiên được dùng trước; hết hạn mức thì tự chuyển sang model kế tiếp. Xóa hết để dùng mặc định (${settings.defaults.evidenceAiModels.join(", ")}).`}
        error={newModelError}
      >
        <div className="space-y-2">
          {form.models.length > 0 ? (
            <ol className="space-y-1">
              {form.models.map((model, index) => (
                <li
                  key={model}
                  className="flex items-center gap-2 rounded-md border border-neutral-200 px-3 py-1.5 text-sm"
                >
                  <span className="w-5 text-neutral-500">{index + 1}.</span>
                  <span className="min-w-0 flex-1 break-all">{model}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={index === 0}
                    aria-label={`Đưa ${model} lên`}
                    onClick={() => moveModel(index, -1)}
                  >
                    Lên
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={index === form.models.length - 1}
                    aria-label={`Đưa ${model} xuống`}
                    onClick={() => moveModel(index, 1)}
                  >
                    Xuống
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Xóa ${model}`}
                    onClick={() => removeModel(index)}
                  >
                    Xóa
                  </Button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-neutral-500">
              Đang dùng danh sách mặc định.
            </p>
          )}
          <div className="flex gap-2">
            <Input
              id="setting-evidence-model"
              className="max-w-xs"
              placeholder="ví dụ: gemini-3.5-flash-lite"
              value={newModel}
              aria-invalid={Boolean(newModelError)}
              onChange={(event) => setNewModel(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addModel();
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={newModel.trim() === "" || Boolean(newModelError)}
              onClick={addModel}
            >
              Thêm model
            </Button>
          </div>
        </div>
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-danger-600">
          {error}
        </p>
      ) : null}
      <Button
        type="submit"
        loading={isSaving}
        disabled={!dirty || invalid}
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
