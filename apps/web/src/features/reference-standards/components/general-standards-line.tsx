"use client";

import { useT } from "@/features/locale";

import { pickStandards } from "../lib/pick-standards";
import { useReferenceStandards } from "./reference-standards-provider";
import { StandardLogoButton } from "./standard-logo-button";

export function GeneralStandardsLine() {
  const t = useT();
  const { config, open } = useReferenceStandards();
  const standards = pickStandards(config, config.general);
  const first = standards[0];
  if (first === undefined) {
    return null;
  }
  return (
    <div className="mt-3 flex max-w-4xl flex-col gap-x-6 sm:flex-row sm:items-start">
      <p className="flex h-12 shrink-0 items-center text-muted sm:h-14">{t("Chuẩn và khung tham chiếu")}:</p>
      <div className="flex min-w-0 flex-wrap gap-x-2 gap-y-1 sm:gap-x-6">
        {standards.map((standard) => (
          <StandardLogoButton
            key={standard.id}
            standard={standard}
            onOpen={() => open(config.general, standard.id)}
            className="w-[calc((100%-1.5rem)/4)] sm:w-24"
            boxClassName="h-12 sm:h-14"
          />
        ))}
      </div>
    </div>
  );
}
