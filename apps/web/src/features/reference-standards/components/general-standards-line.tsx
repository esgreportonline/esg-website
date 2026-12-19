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
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
      <span className="text-sm text-muted">{t("Chuẩn và khung tham chiếu")}</span>
      <div className="flex flex-wrap items-center gap-2">
        {standards.map((standard) => (
          <StandardLogoButton
            key={standard.id}
            standard={standard}
            onOpen={() => open(config.general, standard.id)}
            className="w-24 sm:w-36"
            boxClassName="h-14"
          />
        ))}
      </div>
    </div>
  );
}
