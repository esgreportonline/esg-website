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

export function GroupReferences({ pillarId }: { pillarId: ReferenceGroupCode }) {
  const t = useT();
  const { config, open } = useReferenceStandards();
  const group = config.groups[pillarId];
  const standards = pickStandards(config, group.ids);
  if (standards.length === 0) {
    return null;
  }
  return (
    <section aria-label={t(HEADINGS[pillarId])} className="px-5 pt-4">
      <p className="text-[0.8125rem] text-muted">{t(HEADINGS[pillarId])}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-4">
        {standards.map((standard) => (
          <StandardLogoButton
            key={standard.id}
            standard={standard}
            onOpen={() => open(group.ids, standard.id)}
            className="w-[calc(33.333%-0.5rem)] sm:w-[calc(20%-0.6rem)]"
            boxClassName="h-14 px-2 sm:h-16"
            showText="description"
          />
        ))}
      </div>
      {group.extra !== "" ? (
        <p className="mt-4 text-[0.8125rem] text-muted">
          {t("Tham chiếu bổ sung: {text}", { text: group.extra })}
        </p>
      ) : null}
    </section>
  );
}
