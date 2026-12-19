"use client";

import { useT } from "@/features/locale";

import { pickStandards } from "../lib/pick-standards";
import { useReferenceStandards } from "./reference-standards-provider";
import { StandardLogoButton } from "./standard-logo-button";

export function GeneralStandardsLine() {
  const t = useT();
  const { config, open } = useReferenceStandards();
  const standards = pickStandards(config, config.general);
  if (standards.length === 0) {
    return null;
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="text-[0.8125rem] font-semibold text-primary-800">{t("Chuẩn và khung tham chiếu")}</p>
      <div className="flex flex-wrap items-center gap-2">
        {standards.map((standard) => (
          <StandardLogoButton
            key={standard.id}
            standard={standard}
            onOpen={() => open(config.general, standard.id)}
            className="w-14"
            boxClassName="h-8"
          />
        ))}
      </div>
    </div>
  );
}
