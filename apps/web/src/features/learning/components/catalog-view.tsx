"use client";

import { Award, Clock, ListChecks } from "lucide-react";
import { useEffect, useState } from "react";

import { Button, Card, Container, LoadingRegion, Skeleton } from "@/components/ui";
import { LocaleLink, useT } from "@/features/locale";
import { cn } from "@/lib/cn";

import { CERTIFICATES_PATH, LEVEL_INFO, MY_COURSES_PATH } from "../constants";
import { fetchCatalog } from "../services/learning.service";
import type { CatalogLevel } from "../types";
import { EnrollDialog } from "./enroll-dialog";

type Filter = "all" | "open" | "pending";

type State =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "ready"; released: boolean; levels: CatalogLevel[] };

export function CatalogView() {
  const t = useT();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<CatalogLevel | null>(null);

  useEffect(() => {
    let active = true;
    fetchCatalog()
      .then((result) => {
        if (active) {
          setState({ kind: "ready", released: result.released, levels: result.levels });
        }
      })
      .catch(() => {
        if (active) {
          setState({ kind: "failed" });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const filters: { value: Filter; label: string }[] = [
    { value: "all", label: t("Tất cả cấp") },
    { value: "open", label: t("Có thể học ngay") },
    { value: "pending", label: t("Sắp mở") },
  ];

  const levels =
    state.kind === "ready"
      ? state.levels.filter((level) => filter === "all" || (filter === "open") === level.open)
      : [];

  return (
    <main>
      <Container className="py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-4xl font-bold text-primary-800">{t("Chứng chỉ ESG cho cá nhân")}</h1>
            <p className="mt-2 max-w-2xl text-muted">
              {t("Học theo 5 cấp, làm bài đánh giá và nhận chứng nhận có mã xác thực công khai. Miễn phí.")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <LocaleLink
              href={MY_COURSES_PATH}
              className="inline-flex min-h-10 items-center rounded-control border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-muted"
            >
              {t("Khóa học của tôi")}
            </LocaleLink>
            <LocaleLink
              href={CERTIFICATES_PATH}
              className="inline-flex min-h-10 items-center rounded-control border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-muted"
            >
              {t("Chứng nhận của tôi")}
            </LocaleLink>
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[14rem_1fr]">
          <aside aria-label={t("Bộ lọc")} className="space-y-2">
            <h2 className="text-sm font-semibold">{t("Trạng thái")}</h2>
            <div className="flex flex-wrap gap-2 lg:flex-col">
              {filters.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={filter === item.value}
                  onClick={() => setFilter(item.value)}
                  className={cn(
                    "min-h-10 rounded-control border px-3 text-left text-sm",
                    filter === item.value
                      ? "border-primary-700 bg-primary-100 font-medium text-primary-900"
                      : "border-border bg-surface hover:bg-surface-muted",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </aside>

          <section aria-live="polite">
            {state.kind === "loading" ? (
              <LoadingRegion label={t("Đang tải...")}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Skeleton className="h-56" />
                  <Skeleton className="h-56" />
                </div>
              </LoadingRegion>
            ) : null}
            {state.kind === "failed" ? (
              <p role="alert" className="text-sm text-danger-600">
                {t("Không tải được danh sách khóa học. Vui lòng thử lại.")}
              </p>
            ) : null}
            {state.kind === "ready" && !state.released ? (
              <Card className="p-6 text-center">
                <p className="font-medium">{t("Nội dung học sẽ sớm được cập nhật.")}</p>
              </Card>
            ) : null}
            {state.kind === "ready" && state.released ? (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {levels.map((level) => (
                  <li key={level.level}>
                    <Card className="flex h-full flex-col gap-3 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-control bg-primary-100 px-2 py-1 text-xs font-semibold text-primary-900">
                          <Award aria-hidden className="size-4" />
                          Level {level.level}
                        </span>
                        {level.open ? null : (
                          <span className="text-xs text-muted">{t("Chưa mở")}</span>
                        )}
                      </div>
                      <h2 className="text-lg font-semibold">{LEVEL_INFO[level.level]?.name}</h2>
                      <p className="flex-1 text-sm text-muted">{t(LEVEL_INFO[level.level]?.summary ?? "")}</p>
                      <ul className="space-y-1 text-sm text-muted">
                        <li className="flex items-center gap-2">
                          <ListChecks aria-hidden className="size-4" />
                          {t("{count} câu trắc nghiệm", { count: level.examQuestions })}
                        </li>
                        <li className="flex items-center gap-2">
                          <Clock aria-hidden className="size-4" />
                          {t("{minutes} phút làm bài", { minutes: level.examMinutes })}
                        </li>
                      </ul>
                      <Button disabled={!level.open} onClick={() => setSelected(level)}>
                        {level.open ? t("Bắt đầu học") : t("Sắp mở")}
                      </Button>
                    </Card>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </div>
      </Container>
      {selected ? <EnrollDialog level={selected} onClose={() => setSelected(null)} /> : null}
    </main>
  );
}
