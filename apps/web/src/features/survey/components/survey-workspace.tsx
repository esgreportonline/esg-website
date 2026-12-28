"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import { listImprovementSuggestions, selectSurvey } from "@esg/shared";
import type { ImprovementPlanInput, Survey } from "@esg/shared";

import { Button, Card } from "@/components/ui";
import {
  COMPANY_FIELD_IDS,
  CompanyProfileForm,
  clearReportCode,
} from "@/features/company";
import type { CompanyField, CompanyFormValues } from "@/features/company";
import { BrandThemeCard, useBrandTheme } from "@/features/brand-theme";
import { FeedbackCard } from "@/features/contact";
import { useT } from "@/features/locale";
import { GuidancePanel } from "@/features/guidance";
import { EvidenceReviewsProvider, REVIEW_REASON_TEXT } from "@/features/evidence";
import type { EvidenceItem } from "@/features/evidence";
import { LeaveDialog, registerLocaleSwitchHandler, useLeaveGuard } from "@/features/leave-guard";
import { StandardsStrip, isReferenceGroupCode } from "@/features/reference-standards";

import { useSessionEmail } from "@/features/account";
import { getClaimToken, getReportCode } from "@/features/company";
import { useEvidenceReviewTracker } from "../hooks/use-evidence-reviews";
import { useReportExport } from "../hooks/use-report-export";
import { useServerDraft } from "../hooks/use-server-draft";
import { deleteEvidence, uploadEvidence } from "../services/evidence.service";
import { EmailReminderDialog } from "./email-reminder-dialog";
import { PendingReportBanner } from "./pending-report-banner";
import { ServerDraftPanel } from "./server-draft-panel";
import { useReportPreview } from "../hooks/use-report-preview";
import { useSurveyAnswers } from "../hooks/use-survey-answers";
import { useSurveyDraft } from "../hooks/use-survey-draft";
import { useSurveyNavigation } from "../hooks/use-survey-navigation";
import { clearDraft, getDraftRaw, parseDraft } from "../lib/draft-storage";
import { restoreDraft } from "../lib/draft-state";
import { clearBrandTheme } from "../lib/brand-theme-storage";
import {
  planSampleEvidence,
  renderSampleEvidence,
} from "../lib/sample-evidence";
import { createSampleAnswers, createSampleCompany } from "../lib/sample-fill";
import { clearPlan, loadPlan, savePlan } from "../lib/plan-storage";
import { clearLocaleHandoff, peekLocaleHandoff, stashLocaleHandoff } from "../lib/locale-handoff";
import { EMPTY_DRAFT, countCompleted } from "../lib/progress";
import type { QuestionIssue } from "../lib/report-validation";
import { flattenGroups } from "../lib/survey-tree";
import { toReportAnswers, toSurvey } from "../report/create-report";
import { DraftRestoredNotice } from "./draft-restored-notice";
import { ExportIssuesDialog } from "./export-issues-dialog";
import { GroupFooter } from "./group-footer";
import { GroupSection } from "./group-section";
import { ImprovementPlanCard } from "./improvement-plan-card";
import { JourneyProgress } from "./journey-progress";
import { PillarTabs } from "./pillar-tabs";
import { ProgressSummary } from "./progress-summary";
import { getReportDraftState } from "../lib/report-draft-state";
import type { DraftJumpTarget } from "../lib/report-draft-state";
import { ReportActions } from "./report-actions";
import { ReportDownloadDialog } from "./report-download-dialog";
import type { RejectedEvidenceItem } from "./report-download-dialog";
import { ReportPreviewDialog } from "./report-preview-dialog";
import { ResetReportDialog } from "./reset-report-dialog";

type JumpTarget =
  | { kind: "question"; id: string }
  | { kind: "company"; field: CompanyField };

function subscribeNothing(): () => void {
  return () => undefined;
}

interface SurveyWorkspaceProps {
  intro: ReactNode;
  survey: Survey;
  brandThemeEnabled?: boolean;
  sampleFillEnabled?: boolean;
}

function Hero({ intro, aside }: { intro: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between md:gap-8">
      <div className="min-w-0 md:flex-1">{intro}</div>
      {aside}
    </div>
  );
}

export function SurveyWorkspace({
  intro,
  survey,
  brandThemeEnabled = false,
  sampleFillEnabled = false,
}: SurveyWorkspaceProps) {
  const isClient = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  const [resetCount, setResetCount] = useState(0);

  const handleReset = useCallback(() => {
    clearDraft();
    clearReportCode();
    clearPlan();
    clearBrandTheme();
    setResetCount((count) => count + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  if (!isClient) {
    return (
      <>
        <Hero intro={intro} />
        <div
          aria-busy
          className="h-96 animate-pulse rounded-card border border-border bg-surface-muted"
        />
        <ReportActions
          onPreview={() => undefined}
          onExport={() => undefined}
          isPreviewLoading={false}
          isExporting={false}
          error={null}
          disabled
        />
      </>
    );
  }
  return (
    <LoadedSurveyWorkspace
      key={resetCount}
      intro={intro}
      survey={survey}
      brandThemeEnabled={brandThemeEnabled}
      sampleFillEnabled={sampleFillEnabled}
      onReset={handleReset}
    />
  );
}

function LoadedSurveyWorkspace({
  intro,
  survey: fullSurvey,
  brandThemeEnabled = false,
  sampleFillEnabled = false,
  onReset,
}: SurveyWorkspaceProps & { onReset: () => void }) {
  const t = useT();
  const brand = useBrandTheme();
  const themeLabel =
    brandThemeEnabled || !brand.theme.isDefault
      ? brand.theme.isDefault
        ? t("Giao diện: mặc định")
        : t("Giao diện: thương hiệu")
      : null;
  const allEntries = useMemo(() => flattenGroups(fullSurvey), [fullSurvey]);

  const [initial] = useState(() =>
    restoreDraft(parseDraft(getDraftRaw()), allEntries),
  );
  const [isNoticeVisible, setIsNoticeVisible] = useState(
    initial.savedAt !== null,
  );
  const [company, setCompany] = useState<CompanyFormValues>(initial.company);
  const [handoff] = useState(() => peekLocaleHandoff());
  const [logo, setLogo] = useState<File | null>(() => handoff?.logo ?? null);
  const [plan, setPlan] = useState<ImprovementPlanInput>(() => loadPlan());
  const survey = useMemo(
    () =>
      selectSurvey(fullSurvey, {
        industry: company.industry,
        headcount: company.headcount,
        secondarySectors: company.secondarySectors,
        capabilities: company.capabilities,
      }),
    [
      fullSurvey,
      company.industry,
      company.headcount,
      company.secondarySectors,
      company.capabilities,
    ],
  );
  const entries = useMemo(() => flattenGroups(survey), [survey]);
  const allQuestions = useMemo(
    () => entries.flatMap((entry) => entry.group.questions),
    [entries],
  );
  const { answers, actions: baseActions } = useSurveyAnswers(
    useMemo(() => {
      if (handoff === null) {
        return initial.answers;
      }
      const merged = { ...initial.answers };
      for (const [questionId, evidence] of Object.entries(handoff.evidence)) {
        merged[questionId] = { ...(merged[questionId] ?? EMPTY_DRAFT), evidence: [...evidence] };
      }
      return merged;
    }, [handoff, initial.answers]),
  );
  const session = useSessionEmail();
  const isVerified = session.email !== null;
  const serverDraft = useServerDraft(isVerified);
  const [reminder, setReminder] = useState(false);
  const evidenceReviews = useEvidenceReviewTracker();
  const { register: registerEvidence, track: trackEvidence, release: releaseEvidence } = evidenceReviews;
  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  const { restore: restoreReviews, snapshotStates } = evidenceReviews;
  useEffect(() => {
    if (handoff !== null) {
      restoreReviews(handoff.reviews);
      clearLocaleHandoff();
    }
  }, [handoff, restoreReviews]);
  const logoRef = useRef(logo);
  useEffect(() => {
    logoRef.current = logo;
  }, [logo]);

  const actions = useMemo(
    () => ({
      ...baseActions,
      addEvidence: (questionId: string, file: File) => {
        baseActions.addEvidence(questionId, file);
        registerEvidence(file, questionId);
        const reportCode = getClaimToken() === null ? getReportCode() : null;
        if (!isVerified || reportCode === null) {
          return;
        }
        void uploadEvidence({ reportCode, questionCode: questionId, file })
          .then((item) => {
            if (!trackEvidence(file, item)) {
              void deleteEvidence(item.id).catch(() => undefined);
            }
          })
          .catch(() => undefined);
      },
      removeEvidence: (questionId: string, evidenceId: string) => {
        const item = answersRef.current[questionId]?.evidence.find(
          (entry) => entry.id === evidenceId,
        );
        baseActions.removeEvidence(questionId, evidenceId);
        if (item === undefined) {
          return;
        }
        const serverId = releaseEvidence(item.file);
        if (serverId !== null) {
          void deleteEvidence(serverId).catch(() => undefined);
        }
      },
    }),
    [baseActions, isVerified, registerEvidence, trackEvidence, releaseEvidence],
  );

  const {
    index: activeIndex,
    entry: activeEntry,
    previous: previousEntry,
    next: nextEntry,
    selectGroup,
    selectPillar,
  } = useSurveyNavigation(entries, initial.activeGroupId);

  const draft = useSurveyDraft({
    entries,
    allEntries,
    answers,
    company,
    activeGroupId: activeEntry?.group.id ?? null,
  });

  useLeaveGuard({
    hasUnsavedChanges: draft.isDirty,
    hasEvidence: draft.hasEvidence,
    onSave: draft.persist,
  });

  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  useEffect(() => {
    registerLocaleSwitchHandler(() => {
      if (draftRef.current.isDirty) {
        draftRef.current.persist();
      }
      const evidence: Record<string, EvidenceItem[]> = {};
      for (const [questionId, answer] of Object.entries(answersRef.current)) {
        if (answer.evidence.length > 0) {
          evidence[questionId] = [...answer.evidence];
        }
      }
      stashLocaleHandoff({ evidence, logo: logoRef.current, reviews: snapshotStates() });
    });
    return () => registerLocaleSwitchHandler(null);
  }, [snapshotStates]);

  const suggestions = useMemo(
    () => listImprovementSuggestions(toSurvey(entries), toReportAnswers(entries, answers)),
    [entries, answers],
  );

  function changePlan(next: ImprovementPlanInput) {
    setPlan(next);
    savePlan(next);
  }

  const reportExport = useReportExport({ company, entries, answers, logo, evidenceReviews });
  const reportPreview = useReportPreview({ company, entries, answers, logo, evidenceReviews });
  const draftState = useMemo(
    () => getReportDraftState({ company, entries, answers }, t),
    [company, entries, answers, t],
  );
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [jumpTarget, setJumpTarget] = useState<JumpTarget | null>(null);

  const sectionRef = useRef<HTMLElement>(null);
  const [focusedQuestionId, setFocusedQuestionId] = useState<string | null>(
    null,
  );

  const activePillarId = activeEntry?.pillarId ?? null;
  const activeQuestionIndex = activeEntry
    ? Math.max(
        0,
        activeEntry.group.questions.findIndex(
          (question) => question.id === focusedQuestionId,
        ),
      )
    : 0;
  const activeQuestion =
    activeEntry?.group.questions[activeQuestionIndex] ?? null;

  const completedTotal = countCompleted(allQuestions, answers);

  function updateCompany(field: CompanyField, value: string) {
    setCompany((current) => ({ ...current, [field]: value }));
  }

  function fillSample() {
    const sampleCompany = createSampleCompany(
      company,
      company.reportYear || String(new Date().getFullYear()),
    );
    const sampleSurvey = selectSurvey(fullSurvey, {
      industry: sampleCompany.industry,
      headcount: sampleCompany.headcount,
      secondarySectors: sampleCompany.secondarySectors,
      capabilities: sampleCompany.capabilities,
    });
    const questions = flattenGroups(sampleSurvey).flatMap(
      (entry) => entry.group.questions,
    );
    setCompany(sampleCompany);
    const sampleAnswers = createSampleAnswers(questions);
    for (const answer of sampleAnswers) {
      actions.select(answer.questionId, answer.value);
      actions.setNumber(answer.questionId, answer.number);
      actions.describe(answer.questionId, answer.description);
    }
    const plans = planSampleEvidence(questions, sampleAnswers);
    void Promise.all(
      plans.map((plan, index) => renderSampleEvidence(plan, index)),
    ).then((files) => {
      files.forEach((file, index) => {
        const plan = plans[index];
        if (file !== null && plan !== undefined) {
          actions.addEvidence(plan.questionId, file);
        }
      });
    });
  }

  const evidenceReviewsValue = evidenceReviews.value;
  const rejectedEvidence = useMemo<RejectedEvidenceItem[]>(() => {
    const items: RejectedEvidenceItem[] = [];
    for (const entry of entries) {
      for (const question of entry.group.questions) {
        for (const item of answers[question.id]?.evidence ?? []) {
          const state = evidenceReviewsValue.get(item.file);
          if (state === null || state.review.status !== "invalid" || state.included) {
            continue;
          }
          items.push({
            key: item.id,
            questionId: question.id,
            groupId: entry.group.id,
            questionText: question.text,
            fileName: item.file.name,
            reason:
              state.review.reason === null || state.review.reason === "awaiting_report"
                ? null
                : t(REVIEW_REASON_TEXT[state.review.reason]),
          });
        }
      }
    }
    return items;
  }, [answers, entries, evidenceReviewsValue, t]);

  function jumpToQuestion(issue: Pick<QuestionIssue, "groupId" | "questionId">) {
    reportExport.closeValidation();
    selectGroup(issue.groupId);
    setFocusedQuestionId(issue.questionId);
    setJumpTarget({ kind: "question", id: issue.questionId });
  }

  function jumpToCompany(field: CompanyField) {
    reportExport.closeValidation();
    setJumpTarget({ kind: "company", field });
  }

  function jumpToDraftTarget(target: DraftJumpTarget) {
    if (target.kind === "company") {
      setJumpTarget({ kind: "company", field: target.field });
      return;
    }
    const entry = entries.find((item) =>
      item.group.questions.some(
        (question) => question.id === target.questionId,
      ),
    );
    if (entry === undefined) {
      return;
    }
    selectGroup(entry.group.id);
    setFocusedQuestionId(target.questionId);
    setJumpTarget({ kind: "question", id: target.questionId });
  }

  useEffect(() => {
    if (jumpTarget === null) {
      return;
    }
    const target = document.getElementById(
      jumpTarget.kind === "question"
        ? `question-${jumpTarget.id}`
        : COMPANY_FIELD_IDS[jumpTarget.field],
    );
    if (!target) {
      return;
    }
    const collapsed = target.closest("details");
    if (collapsed && !collapsed.open) {
      collapsed.open = true;
    }
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    const focusable =
      jumpTarget.kind === "question"
        ? target.querySelector<HTMLElement>("input, textarea, select, button")
        : target;
    focusable?.focus({ preventScroll: true });
  }, [jumpTarget]);

  function goToGroup(groupId: string) {
    selectGroup(groupId);
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <EvidenceReviewsProvider value={evidenceReviews.value}>
      <Hero
        intro={intro}
        aside={
          <ProgressSummary
            completed={completedTotal}
            total={allQuestions.length}
            savedAt={draft.savedAt}
            isDirty={draft.isDirty}
            saveFailed={draft.saveFailed}
          />
        }
      />
      {sampleFillEnabled ? (
        <div className="mb-4">
          <Button type="button" variant="secondary" onClick={fillSample}>
            {t("Điền báo cáo mẫu")}
          </Button>
          <span className="ml-3 text-[0.8125rem] text-muted">
            {t("Chỉ dùng để kiểm thử, không bật trên production.")}
          </span>
        </div>
      ) : null}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]">
        <aside aria-label={t("Thông tin doanh nghiệp")} className="min-w-0 space-y-4">
          <ServerDraftPanel
            isVerified={isVerified}
            state={serverDraft}
            onRequestVerify={() => setReminder(true)}
          />
          <CompanyProfileForm
            values={company}
            onFieldChange={updateCompany}
            logo={logo}
            onLogoChange={setLogo}
            onSaved={draft.persist}
          />
        </aside>

        <section
          ref={sectionRef}
          aria-labelledby="survey-heading"
          className="min-w-0 scroll-mt-20"
        >
          <Card>
            <div className="border-b border-border px-5 py-3">
              <h2 id="survey-heading" className="text-base">
                {t("Bộ câu hỏi đánh giá ESG")}
              </h2>
            </div>

            {isReferenceGroupCode(activePillarId) ? <StandardsStrip pillarId={activePillarId} /> : null}

            {isNoticeVisible && initial.savedAt !== null ? (
              <div className="mt-4 px-5">
                <DraftRestoredNotice
                  savedAt={initial.savedAt}
                  onDismiss={() => setIsNoticeVisible(false)}
                />
              </div>
            ) : null}

            <div className="mt-4 px-5">
              <PillarTabs
                survey={survey}
                activePillarId={activePillarId}
                answers={answers}
                onSelectPillar={selectPillar}
              />
            </div>

            <div
              id="survey-panel"
              role="tabpanel"
              aria-labelledby={
                activePillarId ? `pillar-tab-${activePillarId}` : undefined
              }
              className="px-5 py-5"
            >
              {activeEntry ? (
                <GroupSection
                  position={activeIndex + 1}
                  total={entries.length}
                  group={activeEntry.group}
                  answers={answers}
                  activeQuestionId={activeQuestion?.id ?? null}
                  actions={actions}
                  onFocusQuestion={setFocusedQuestionId}
                />
              ) : (
                <p className="rounded-card border border-dashed border-border-strong p-8 text-center text-sm text-muted">
                  {t(
                    "Chưa có câu hỏi phù hợp. Vui lòng chọn lĩnh vực hoạt động và quy mô nhân sự để xem bộ câu hỏi.",
                  )}
                </p>
              )}
            </div>

            {activeEntry ? (
              <GroupFooter
                position={activeIndex + 1}
                total={entries.length}
                hasPrevious={previousEntry !== null}
                hasNext={nextEntry !== null}
                isDirty={draft.isDirty}
                saveFailed={draft.saveFailed}
                onPrevious={() => {
                  if (previousEntry) {
                    goToGroup(previousEntry.group.id);
                  }
                }}
                onSaveAndContinue={() => {
                  draft.saveNow();
                  if (nextEntry) {
                    goToGroup(nextEntry.group.id);
                  }
                }}
              />
            ) : null}
          </Card>
        </section>

        <aside
          aria-label={t("Hướng dẫn và tiến độ")}
          className="min-w-0 space-y-6 lg:sticky lg:top-22 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"
        >
          <GuidancePanel
            question={activeQuestion}
            questionNumber={activeQuestionIndex + 1}
          />
          <JourneyProgress
            entries={entries}
            answers={answers}
            activeGroupId={activeEntry?.group.id ?? null}
            onSelectGroup={goToGroup}
            onReset={() => setIsResetOpen(true)}
          />
        </aside>

        {reportExport.validation ? (
          <ExportIssuesDialog
            validation={reportExport.validation}
            onJumpToCompany={jumpToCompany}
            onJumpToQuestion={jumpToQuestion}
            onClose={reportExport.closeValidation}
          />
        ) : null}

        {reportExport.isDownloadOpen ? (
          <ReportDownloadDialog
            isDraft={draftState.isDraft}
            reasons={draftState.reasons}
            onJump={(target) => {
              reportExport.closeDownload();
              jumpToDraftTarget(target);
            }}
            rejectedEvidence={rejectedEvidence}
            onJumpToEvidence={(item) => {
              reportExport.closeDownload();
              jumpToQuestion(item);
            }}
            exportingFormat={reportExport.exportingFormat}
            error={reportExport.error}
            themeLabel={themeLabel}
            onLinkEmail={reportExport.linkEmail}
            onDownload={(format) => void reportExport.downloadReport(format)}
            onClose={reportExport.closeDownload}
          />
        ) : null}

        {reportPreview.preview ? (
          <ReportPreviewDialog
            preview={reportPreview.preview}
            themeLabel={themeLabel}
            onClose={reportPreview.closePreview}
          />
        ) : null}

        {isResetOpen ? (
          <ResetReportDialog
            onConfirm={onReset}
            onClose={() => setIsResetOpen(false)}
          />
        ) : null}

        <LeaveDialog />
      </div>

      <ImprovementPlanCard plan={plan} suggestions={suggestions} onChange={changePlan} />

      {brandThemeEnabled ? <BrandThemeCard brand={brand} /> : null}

      <ReportActions
        onPreview={() => void reportPreview.openPreview()}
        onExport={() => void reportExport.exportReport()}
        isPreviewLoading={reportPreview.isLoading}
        isExporting={reportExport.isExporting}
        error={reportExport.error ?? reportPreview.error}
        evidenceProgress={reportExport.evidenceProgress}
        draftState={draftState}
        onJump={jumpToDraftTarget}
      />

      <PendingReportBanner onLinkEmail={reportExport.linkEmail} />

      <FeedbackCard />

      {reminder ? (
        <EmailReminderDialog
          onVerified={async () => {
            await session.refresh();
            setReminder(false);
          }}
          onClose={() => setReminder(false)}
        />
      ) : null}
    </EvidenceReviewsProvider>
  );
}
