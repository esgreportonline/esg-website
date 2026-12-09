"use client";

import type { BankImportResult, BankSummary } from "@esg/shared";
import { Download } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";

import { Button, Field, Input, Modal } from "@/components/ui";
import { controlClassName } from "@/components/ui/control-styles";
import { Notice } from "@/features/backoffice/components/states";
import { useNotify } from "@/features/backoffice/components/toast";
import { errorMessage, sendForm } from "@/features/backoffice/lib/api";

import { downloadBank, downloadTemplate } from "../lib/download";
import { ChangeSummary } from "./change-summary";
import { Section } from "./form-controls";
import { IssueList } from "./issue-list";

const MAX_BYTES = 5 * 1024 * 1024;

export function ImportDialog({
  published,
  draft,
  onClose,
  onImported,
}: {
  published: BankSummary | undefined;
  draft: BankSummary | undefined;
  onClose: () => void;
  onImported: (bankId: string) => void;
}) {
  const notify = useNotify();
  const [file, setFile] = useState<File | null>(null);
  const [version, setVersion] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<BankImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tooLarge = file !== null && file.size > MAX_BYTES;
  const removed = result?.ok ? result.changes.removed.length : 0;

  async function run(dryRun: boolean) {
    if (file === null || busy) {
      return;
    }
    const form = new FormData();
    form.set("file", file);
    form.set("version", version.trim());
    if (note.trim() !== "") {
      form.set("note", note.trim());
    }
    form.set("dryRun", String(dryRun));
    setError(null);
    setBusy(true);
    try {
      const next = await sendForm<BankImportResult>(
        "/admin/question-banks/import",
        form,
      );
      setResult(next);
      if (next.imported && next.bankId !== null) {
        notify(`Đã nhập ${next.questions} câu vào bản nháp ${next.version}.`);
        onImported(next.bankId);
        return;
      }
      setBusy(false);
    } catch (caught) {
      setError(
        errorMessage(
          caught,
          "Không đọc được file. Nếu bạn vừa sửa file, hãy chọn lại.",
        ),
      );
      setBusy(false);
    }
  }

  async function download(task: () => Promise<void>) {
    try {
      await task();
    } catch (caught) {
      notify(errorMessage(caught, "Không tải được file."), "error");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(true);
  }

  const reset = () => {
    setResult(null);
    setError(null);
  };

  const downloadIcon = <Download aria-hidden className="size-4" />;

  return (
    <Modal
      title="Nhập bộ câu hỏi từ Excel"
      onClose={onClose}
      dismissible={!busy}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Bước 1. Tải file về và sửa</h3>
          <p className="text-sm text-muted">
            File có sẵn tab hướng dẫn và danh sách chọn. File nhập lên sẽ thay{" "}
            <strong>toàn bộ</strong> bộ câu hỏi trong bản nháp, nên khi chỉ sửa
            vài câu hãy tải bộ đang có, đừng dùng mẫu trống.
          </p>
          <div className="flex flex-wrap gap-2">
            {draft ? (
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={downloadIcon}
                onClick={() => void download(() => downloadBank(draft))}
              >
                Tải bản nháp đang sửa ({draft.version})
              </Button>
            ) : null}
            {published ? (
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={downloadIcon}
                onClick={() => void download(() => downloadBank(published))}
              >
                Tải bộ câu hỏi đang dùng ({published.version})
              </Button>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              leadingIcon={downloadIcon}
              onClick={() => void download(downloadTemplate)}
            >
              Tải file mẫu trống
            </Button>
          </div>
        </section>
        <Field
          label="Bước 2. Chọn file đã sửa (.xlsx)"
          htmlFor="import-file"
          required
          hint="File tải từ Google Sheet đang dùng (Tệp → Tải xuống → Microsoft Excel) cũng nhập được."
          error={tooLarge ? "File lớn hơn 5 MB." : undefined}
        >
          <input
            id="import-file"
            type="file"
            accept=".xlsx"
            className={controlClassName}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              reset();
            }}
          />
        </Field>
        <Section title="Tùy chọn (không bắt buộc)">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Số phiên bản"
              htmlFor="import-version"
              hint="Để trống để hệ thống tự chọn."
            >
              <Input
                id="import-version"
                maxLength={30}
                value={version}
                onChange={(event) => {
                  setVersion(event.target.value);
                  reset();
                }}
              />
            </Field>
            <Field
              label="Ghi chú"
              htmlFor="import-note"
              hint="Ví dụ: cập nhật theo góp ý tháng 11."
            >
              <Input
                id="import-note"
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
          </div>
        </Section>
        {error ? (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        ) : null}
        {result ? (
          <div className="space-y-3" aria-live="polite">
            <p className="text-sm">
              {result.ok ? (
                <>
                  File hợp lệ: {result.questions} câu hỏi, sẽ vào bản nháp{" "}
                  <strong>{result.version}</strong>.
                </>
              ) : (
                "File còn lỗi, chưa nhập được. Sửa các dòng bên dưới trong file Excel, lưu lại rồi chọn lại file."
              )}
            </p>
            {result.replacesDraft && result.ok ? (
              <Notice tone="warning">
                Đã có bản nháp {result.version}. Nhập file sẽ{" "}
                <strong>thay toàn bộ</strong> nội dung bản nháp đó, gồm cả
                những gì đã sửa trên trang này.
              </Notice>
            ) : null}
            {removed > 0 ? (
              <Notice tone="warning">
                <strong>{removed} câu</strong> đang có sẽ bị bỏ vì không còn
                trong file. Xem danh sách bên dưới trước khi nhập.
              </Notice>
            ) : null}
            {result.ok && result.changes.comparedTo !== null ? (
              <ChangeSummary
                title={
                  result.replacesDraft
                    ? `So với bản nháp ${result.changes.comparedTo} hiện tại`
                    : `So với phiên bản đang xuất bản (${result.changes.comparedTo})`
                }
                changes={result.changes}
              />
            ) : null}
            {result.issues.length > 0 ? (
              <IssueList issues={result.issues} />
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="submit"
            variant={result?.ok ? "secondary" : "primary"}
            loading={busy && !result?.ok}
            disabled={file === null || tooLarge || busy}
          >
            Kiểm tra file
          </Button>
          {result?.ok ? (
            <Button loading={busy} onClick={() => void run(false)}>
              {result.replacesDraft
                ? "Thay bản nháp"
                : "Nhập thành bản nháp"}
            </Button>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
