import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { INDUSTRY_SOURCES } from "../src/constants";
import { CAPABILITY_OPTIONS, profileSchema } from "../src/profile";
import { selectSurvey } from "../src/select-survey";
import type { Question, QuestionRoute, Survey } from "../src/survey";

const MODULES: ReadonlyArray<{
  source: Question["source"];
  capabilities: string[];
}> = [
  { source: "MAN", capabilities: ["machinery", "chemicals"] },
  { source: "RET", capabilities: ["warehouse", "fleet"] },
  { source: "SER", capabilities: [] },
  { source: "ICT", capabilities: ["cloud_ai"] },
  { source: "CON", capabilities: ["construction"] },
  { source: "AGR", capabilities: ["food", "animals"] },
  { source: "EDU", capabilities: ["minors"] },
  { source: "OTH", capabilities: ["unknown"] },
];

function question(
  id: string,
  source: Question["source"],
  tier: Question["tier"],
  route?: QuestionRoute,
): Question {
  return {
    id,
    groupId: `g-${source}`,
    order: 0,
    text: id,
    topic: "",
    source,
    tier,
    inputType: "PRACTICE",
    unit: "",
    required: true,
    improvementHint: "",
    guidance: { title: "", body: "", suggestedEvidence: "", tip: "" },
    ...(route === undefined ? {} : { route }),
  };
}

function buildSurvey(withRoutes: boolean): Survey {
  const groups = [
    {
      id: "g-COMMON",
      pillarId: "E",
      order: 1,
      title: "Chung",
      description: "",
      questions: [
        question("C-001", "COMMON", "basic"),
        question("C-002", "COMMON", "extended"),
      ],
    },
    ...MODULES.map((module, index) => ({
      id: `g-${module.source}`,
      pillarId: "E",
      order: 100 + index,
      title: module.source,
      description: "",
      questions: [
        question(
          `${module.source}-001`,
          module.source,
          "basic",
          withRoutes
            ? { sectorAny: [module.source], capabilityAny: module.capabilities }
            : undefined,
        ),
        question(
          `${module.source}-002`,
          module.source,
          "extended",
          withRoutes
            ? { sectorAny: [module.source], capabilityAny: module.capabilities }
            : undefined,
        ),
      ],
    })),
  ];
  return [{ id: "E", name: "Môi trường", icon: "sprout", order: 1, groups }];
}

function ids(survey: Survey): string[] {
  return survey.flatMap((pillar) =>
    pillar.groups.flatMap((group) => group.questions.map((item) => item.id)),
  );
}

const survey = buildSurvey(true);

describe("selectSurvey", () => {
  it("QA01: mỗi ngành chính chỉ có câu chung và đúng module ngành, mức cơ bản không có câu mở rộng", () => {
    for (const [industry, source] of Object.entries(INDUSTRY_SOURCES)) {
      const basic = ids(selectSurvey(survey, { industry, headcount: "lt-10" }));
      assert.deepEqual(basic, ["C-001", `${source}-001`]);
      const extended = ids(selectSurvey(survey, { industry, headcount: "gte-500" }));
      assert.deepEqual(extended, [
        "C-001",
        "C-002",
        `${source}-001`,
        `${source}-002`,
      ]);
    }
  });

  it("QA02: ngành chính MAN, ngành phụ RET, hoạt động machinery và warehouse gộp hai module một lần", () => {
    const result = ids(
      selectSurvey(survey, {
        industry: "manufacturing",
        headcount: "lt-10",
        secondarySectors: "retail",
        capabilities: "machinery,warehouse",
      }),
    );
    assert.deepEqual(result, ["C-001", "MAN-001", "RET-001"]);
    assert.equal(new Set(result).size, result.length);
  });

  it("QA03: dịch vụ chính với hoạt động chưa xác định thêm module OTH", () => {
    const result = ids(
      selectSurvey(survey, {
        industry: "services",
        headcount: "lt-10",
        capabilities: "unknown",
      }),
    );
    assert.deepEqual(result, ["C-001", "SER-001", "OTH-001"]);
  });

  it("QA04: dịch vụ chính có làm việc với trẻ em thêm module EDU", () => {
    const result = ids(
      selectSurvey(survey, {
        industry: "services",
        headcount: "lt-10",
        capabilities: "minors",
      }),
    );
    assert.deepEqual(result, ["C-001", "SER-001", "EDU-001"]);
  });

  it("hoạt động đặc thù thêm module ngành khác kể cả khi ngành chính không khớp", () => {
    assert.deepEqual(
      ids(
        selectSurvey(survey, {
          industry: "retail",
          headcount: "lt-10",
          capabilities: "chemicals",
        }),
      ),
      ["C-001", "MAN-001", "RET-001"],
    );
  });

  it("module chỉ có điều kiện ngành (SER) không được thêm bởi hoạt động bất kỳ", () => {
    assert.deepEqual(
      ids(
        selectSurvey(survey, {
          industry: "it",
          headcount: "lt-10",
          capabilities: "machinery,warehouse,minors",
        }),
      ),
      ["C-001", "MAN-001", "RET-001", "ICT-001", "EDU-001"],
    );
  });

  it("ngành phụ thêm module và mức mở rộng vẫn theo quy mô nhân sự", () => {
    const result = ids(
      selectSurvey(survey, {
        industry: "construction",
        headcount: "50-199",
        secondarySectors: "agriculture,education",
      }),
    );
    assert.deepEqual(result, [
      "C-001",
      "C-002",
      "CON-001",
      "CON-002",
      "AGR-001",
      "AGR-002",
      "EDU-001",
      "EDU-002",
    ]);
  });

  it("giá trị lạ trong ngành phụ và hoạt động bị bỏ qua", () => {
    assert.deepEqual(
      ids(
        selectSurvey(survey, {
          industry: "manufacturing",
          headcount: "lt-10",
          secondarySectors: "khong-co,",
          capabilities: "khong-co",
        }),
      ),
      ["C-001", "MAN-001"],
    );
  });

  it("chưa chọn ngành chính thì chỉ có câu chung", () => {
    assert.deepEqual(
      ids(selectSurvey(survey, { industry: "", headcount: "" })),
      ["C-001"],
    );
  });

  it("câu không có route chỉ theo ngành chính và ngành phụ, không theo hoạt động", () => {
    const legacy = buildSurvey(false);
    assert.deepEqual(
      ids(
        selectSurvey(legacy, {
          industry: "manufacturing",
          headcount: "lt-10",
          secondarySectors: "retail",
          capabilities: "minors",
        }),
      ),
      ["C-001", "MAN-001", "RET-001"],
    );
  });

  it("giữ thứ tự nhóm ổn định dù ngành phụ và hoạt động chọn theo thứ tự nào", () => {
    const first = ids(
      selectSurvey(survey, {
        industry: "retail",
        headcount: "lt-10",
        secondarySectors: "manufacturing",
        capabilities: "minors,cloud_ai",
      }),
    );
    const second = ids(
      selectSurvey(survey, {
        industry: "retail",
        headcount: "lt-10",
        secondarySectors: "manufacturing",
        capabilities: "cloud_ai,minors",
      }),
    );
    assert.deepEqual(first, second);
    assert.deepEqual(first, ["C-001", "MAN-001", "RET-001", "ICT-001", "EDU-001"]);
  });
});

describe("lựa chọn hoạt động đặc thù", () => {
  it("có mã unknown và hồ sơ chấp nhận mã này", () => {
    assert.ok(CAPABILITY_OPTIONS.some((option) => option.value === "unknown"));
    const base = Object.fromEntries(
      [
        "tradingName",
        "legalForm",
        "countries",
        "sites",
        "secondarySectors",
        "activities",
        "capabilities",
        "hasEmployees",
        "hasContractors",
        "markets",
        "revenueBand",
        "supplierGroups",
        "downstreamGroups",
        "dataLimitations",
        "confirmingRole",
      ].map((key) => [key, ""]),
    );
    const result = profileSchema.safeParse({ ...base, capabilities: "minors,unknown" });
    assert.equal(result.success, true);
  });
});
