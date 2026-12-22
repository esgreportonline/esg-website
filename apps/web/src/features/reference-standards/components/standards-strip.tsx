"use client";

import type { ReferenceGroupCode } from "@esg/shared";

import { msg, useT } from "@/features/locale";

import { pickStandards } from "../lib/pick-standards";
import { useReferenceStandards } from "./reference-standards-provider";
import { StandardLogoButton } from "./standard-logo-button";

const HEADINGS: Readonly<Record<ReferenceGroupCode, string>> = {
  E: msg("Các khung tham chiếu cho bộ câu hỏi Môi trường"),
  S: msg("Các khung tham chiếu cho bộ câu hỏi Xã hội"),
  G: msg("Các khung tham chiếu cho bộ câu hỏi Quản trị"),
};

export function isReferenceGroupCode(value: string | null): value is ReferenceGroupCode {
  return value === "E" || value === "S" || value === "G";
}

export function StandardsStrip({ pillarId }: { pillarId: ReferenceGroupCode }) {
  const t = useT();
  const { config, open } = useReferenceStandards();
  const ids = config.groups[pillarId].ids;
  const standards = pickStandards(config, ids);
  if (standards.length === 0) {
    return null;
  }
  const first = standards[0];
  return (
    <section aria-label={t(HEADINGS[pillarId])} className="border-b border-border px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[0.875rem] text-foreground">{t(HEADINGS[pillarId])}</p>
        {first !== undefined ? (
          <button
            type="button"
            onClick={() => open(ids, first.id)}
            className="text-[0.8125rem] font-medium text-primary-700 underline-offset-2 hover:underline"
          >
            {t("Tìm hiểu chi tiết các chuẩn")}
          </button>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-4">
        {standards.map((standard) => (
          <StandardLogoButton
            key={standard.id}
            standard={standard}
            onOpen={() => open(ids, standard.id)}
            className="w-[calc((100%-2.1rem)/3)] sm:w-[calc((100%-4.2rem)/5)]"
            boxClassName="h-14 px-2 sm:h-16"
            showText="description"
          />
        ))}
      </div>
    </section>
  );
}
