import type { ReferenceStandard, ReferenceStandardsInput } from "@esg/shared";

export function pickStandards(config: ReferenceStandardsInput, ids: readonly string[]): ReferenceStandard[] {
  const byId = new Map(config.standards.map((standard) => [standard.id, standard]));
  const picked: ReferenceStandard[] = [];
  for (const id of ids) {
    const standard = byId.get(id);
    if (standard !== undefined) {
      picked.push(standard);
    }
  }
  return picked;
}
