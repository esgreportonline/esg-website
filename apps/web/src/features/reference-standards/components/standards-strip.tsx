"use client";

import { useT } from "@/features/locale";

import { pickStandards } from "../lib/pick-standards";
import { useReferenceStandards } from "./reference-standards-provider";
import { StandardLogoButton } from "./standard-logo-button";

export function StandardsStrip() {
  const t = useT();
  const { config, open } = useReferenceStandards();
  const standards = pickStandards(config, config.strip);
  if (standards.length === 0) {
    return null;
  }
  const first = standards[0];
  return (
    <section aria-labelledby="standards-strip-heading" className="border-b border-border px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id="standards-strip-heading" className="text-[0.9375rem] font-semibold text-primary-800">
          {t("Chuẩn & khung tham chiếu ESG")}
        </h3>
        {first !== undefined ? (
          <button
            type="button"
            onClick={() => open(config.strip, first.id)}
            className="text-[0.8125rem] font-medium text-primary-700 underline-offset-2 hover:underline"
          >
            {t("Tìm hiểu chi tiết các chuẩn")}
          </button>
        ) : null}
      </div>
      <p className="mt-1 text-[0.8125rem] text-muted">
        {t("Bộ khung, tiêu chuẩn và sáng kiến quốc tế được ESG Report Online áp dụng làm cơ sở đánh giá và lập báo cáo.")}
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-x-2.5 gap-y-3">
        {standards.map((standard) => (
          <StandardLogoButton
            key={standard.id}
            standard={standard}
            onOpen={() => open(config.strip, standard.id)}
            className="w-[calc(33.333%-0.5rem)] sm:w-[calc(20%-0.5rem)]"
            boxClassName="h-12"
            showText="subtitle"
          />
        ))}
      </div>
    </section>
  );
}
