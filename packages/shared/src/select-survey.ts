import {
  COMMON_SOURCE,
  HEADCOUNT_TIERS,
  INDUSTRY_SOURCES,
} from "./constants";
import type { HeadcountValue, IndustryValue } from "./constants";
import { splitCodes } from "./profile";
import type { Question, Survey } from "./survey";

export interface SurveySelection {
  readonly industry: string;
  readonly headcount: string;
  readonly secondarySectors?: string;
  readonly capabilities?: string;
}

function isIndustry(value: string): value is IndustryValue {
  return value in INDUSTRY_SOURCES;
}

function isHeadcount(value: string): value is HeadcountValue {
  return value in HEADCOUNT_TIERS;
}

function activeSectors(selection: SurveySelection): ReadonlySet<string> {
  const sectors = new Set<string>();
  const codes = [
    selection.industry,
    ...splitCodes(selection.secondarySectors ?? ""),
  ];
  for (const code of codes) {
    if (isIndustry(code)) {
      sectors.add(INDUSTRY_SOURCES[code]);
    }
  }
  return sectors;
}

export function selectSurvey(
  survey: Survey,
  selection: SurveySelection,
): Survey {
  const sectors = activeSectors(selection);
  const capabilities = new Set(splitCodes(selection.capabilities ?? ""));
  const includesExtended =
    isHeadcount(selection.headcount) &&
    HEADCOUNT_TIERS[selection.headcount] === "extended";

  function inScope(question: Question): boolean {
    if (question.source === COMMON_SOURCE) {
      return true;
    }
    const { route } = question;
    if (route === undefined) {
      return sectors.has(question.source);
    }
    return (
      route.sectorAny.some((sector) => sectors.has(sector)) ||
      route.capabilityAny.some((capability) => capabilities.has(capability))
    );
  }

  return survey.map((pillar) => ({
    ...pillar,
    groups: pillar.groups
      .map((group) => ({
        ...group,
        questions: group.questions.filter(
          (question) =>
            inScope(question) &&
            (question.tier === "basic" || includesExtended),
        ),
      }))
      .filter((group) => group.questions.length > 0),
  }));
}
