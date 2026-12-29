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
    <div className="mt-3 flex max-w-4xl flex-col sm:flex-row sm:items-start sm:gap-x-4">
      <p className="flex h-10 shrink-0 items-center text-muted sm:h-9">{t("Chuẩn và khung tham chiếu")}:</p>
      <div className="flex min-w-0 flex-wrap gap-x-2 gap-y-1 sm:gap-x-5">
        {standards.map((standard) => (
          <StandardLogoButton
            key={standard.id}
            standard={standard}
            onOpen={() => open(config.general, standard.id)}
            className="w-[calc((100%-1.5rem)/4)] sm:w-auto sm:max-w-28"
            boxClassName="h-10 sm:h-9 sm:w-auto sm:max-w-28"
          />
        ))}
      </div>
    </div>
  );
}
