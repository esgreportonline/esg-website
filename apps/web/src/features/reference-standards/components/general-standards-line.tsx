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
    <div className="mt-4 space-y-2.5">
      <p className="text-sm text-muted">{t("Chuẩn và khung tham chiếu")}</p>
      <div className="flex flex-wrap gap-2.5 sm:gap-3">
        {standards.map((standard) => (
          <StandardLogoButton
            key={standard.id}
            standard={standard}
            onOpen={() => open(config.general, standard.id)}
            className="w-[7.25rem] sm:w-36"
            boxClassName="h-14 sm:h-16"
          />
        ))}
      </div>
    </div>
  );
}
