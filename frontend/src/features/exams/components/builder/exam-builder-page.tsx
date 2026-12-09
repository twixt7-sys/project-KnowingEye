import { ArrowLeft, Loader2, PlayCircle } from "@/shared/icons";
import { Link, useParams } from "react-router";

import { BuilderCandidatesTab } from "@/features/exams/components/builder/builder-candidates-tab";
import { BuilderPublishTab } from "@/features/exams/components/builder/builder-publish-tab";
import { BuilderQuestionsTab } from "@/features/exams/components/builder/builder-questions-tab";
import { BuilderSettingsTab } from "@/features/exams/components/builder/builder-settings-tab";
import { ExamEditLockNotice } from "@/features/exams/components/builder/exam-edit-lock-notice";
import { useCanPreviewExam } from "@/features/exams/hooks/use-can-preview-exam";
import { useExamBuilder } from "@/features/exams/hooks/use-exam-builder";
import { examPreviewPath } from "@/features/exams/lib/exam-paths";
import type { BuilderTab } from "@/features/exams/schemas/builder-schemas";
import { CapsuleSelector } from "@/shared/components/common/capsule-selector";
import { PageShell } from "@/shared/components/layout/page-shell";
import { buttonVariants } from "@/shared/components/ui/button";
import { cn } from "@/shared/components/ui/utils";

const TABS: { key: BuilderTab; label: string }[] = [
  { key: "settings", label: "Exam settings" },
  { key: "questions", label: "Questions" },
  { key: "candidates", label: "Candidates" },
  { key: "publish", label: "Review & publish" },
];

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export function ExamBuilderPage() {
  const { examId } = useParams();
  const id = Number(examId);
  const builder = useExamBuilder(id);
  const canPreviewExam = useCanPreviewExam();
  const canPreview = canPreviewExam(builder.exam?.created_by);

  if (builder.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" />
        Loading exam builder…
      </div>
    );
  }

  if (builder.loadError && !builder.exam) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-status-alert max-w-md">{builder.loadError}</p>
        <Link
          to="/examiner"
          className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Back to dashboard
        </Link>
      </div>
    );
  }

  if (!builder.form || !builder.exam) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-muted-foreground">Exam not found.</p>
        <Link to="/examiner" className="text-sm text-primary hover:underline">
          Back to dashboard
        </Link>
      </div>
    );
  }

  return (
    <PageShell accent="exams" enter className="mx-auto w-full max-w-6xl">
      <header className="relative overflow-hidden rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/50 sm:p-6">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-12 -top-12 h-44 w-44 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--primary)_14%,transparent),transparent)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-16 -right-12 h-40 w-40 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--secondary)_14%,transparent),transparent)]"
        />
        <Link
          to={builder.exam.status === "archived" ? "/examiner/archived" : "/examiner"}
          className="relative inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />{" "}
          {builder.exam.status === "archived" ? "Back to archived exams" : "Back to dashboard"}
        </Link>
        <div className="relative mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{builder.exam.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {builder.exam.exam_code ? `Code: ${builder.exam.exam_code} · ` : ""}
              <span className="tabular-nums">
                {builder.questions.length} questions · {builder.totalPoints} pts
              </span>{" "}
              ·{" "}
              <span className="font-medium text-foreground">
                {builder.exam.status === "active" ? "Published" : capitalize(builder.exam.status)}
              </span>
            </p>
          </div>
          {canPreview && (
            <Link
              to={examPreviewPath(builder.exam.id)}
              className={cn(buttonVariants({ variant: "outline" }), "self-start sm:self-auto")}
            >
              <PlayCircle className="h-4 w-4" /> Preview as student
            </Link>
          )}
        </div>
      </header>

      {builder.error && (
        <div className="rounded-xl border border-status-alert/30 bg-status-alert/5 px-4 py-3 text-sm text-status-alert">
          {builder.error}
        </div>
      )}
      {builder.message && (
        <div className="rounded-xl border border-status-safe/30 bg-status-safe/5 px-4 py-3 text-sm text-status-safe">
          {builder.message}
        </div>
      )}

      <div className="overflow-x-auto pb-1">
        <CapsuleSelector
          id="builder-tabs"
          aria-label="Exam builder sections"
          className="min-w-[30rem] md:max-w-2xl"
          value={builder.tab}
          onChange={(key) => builder.setTab(key)}
          options={TABS.map(({ key, label }) => ({ value: key, label }))}
        />
      </div>

      <ExamEditLockNotice
        exam={builder.exam}
        onCandidatesTab={builder.tab === "candidates"}
        onUnpublish={builder.unpublish}
        unpublishPending={builder.unpublishPending}
        onEditCandidates={() => builder.setTab("candidates")}
      />

      {builder.tab === "settings" && (
        <BuilderSettingsTab
          exam={builder.exam}
          form={builder.form}
          setForm={builder.setForm}
          editable={builder.examEditable}
          saving={builder.saving}
          onSave={builder.saveSettings}
        />
      )}

      {builder.tab === "questions" && (
        <BuilderQuestionsTab
          examId={builder.exam.id}
          questions={builder.questions}
          sections={builder.sections}
          editable={builder.examEditable}
          canPreview={canPreview}
          saving={builder.saving}
          showQuestionForm={builder.showQuestionForm}
          editingQuestion={builder.editingQuestion}
          questionDraft={builder.questionDraft}
          setQuestionDraft={builder.setQuestionDraft}
          questionAttachments={builder.questionAttachments}
          pendingFiles={builder.pendingFiles}
          setPendingFiles={builder.setPendingFiles}
          attachmentBusy={builder.attachmentBusy}
          questionError={builder.questionError}
          importForm={builder.importForm}
          importStatus={builder.importStatus}
          importProblems={builder.importProblems}
          importBusy={builder.importBusy}
          formDownloadBusy={builder.formDownloadBusy}
          onOpenNew={builder.openNewQuestion}
          onAddSection={builder.addSection}
          onRenameSection={builder.renameSection}
          onRemoveSection={builder.removeSection}
          onEdit={builder.openEditQuestion}
          onDelete={builder.removeQuestion}
          onReorder={builder.reorderQuestionsByIds}
          onCloseQuestionForm={builder.closeQuestionForm}
          onSaveQuestion={builder.saveQuestion}
          onAttachmentPick={builder.handleAttachmentPick}
          onRemoveAttachment={builder.removeAttachment}
          onUploadOptionImage={builder.uploadOptionImageForQuestion}
          onCreateSection={builder.createSectionForQuestion}
          onDownloadImportForm={builder.downloadImportForm}
          onImportFile={builder.handleImportFile}
          onRecheckImport={builder.recheckImport}
          onClearImport={builder.clearImport}
          onRunImport={builder.runImport}
        />
      )}

      {builder.tab === "candidates" && (
        <BuilderCandidatesTab
          examId={builder.exam.id}
          exclusionEnforced={
            builder.exam.exclude_completed_examinees === true && !builder.exam.is_practice
          }
          assignments={builder.assignments}
          candidateEmail={builder.candidateEmail}
          setCandidateEmail={builder.setCandidateEmail}
          candidateCsv={builder.candidateCsv}
          setCandidateCsv={builder.setCandidateCsv}
          onAddCandidate={builder.addCandidate}
          onImportCandidates={builder.importCandidates}
          addCandidatePending={builder.addCandidatePending}
          importCandidatesPending={builder.importCandidatesPending}
        />
      )}

      {builder.tab === "publish" && builder.readiness && (
        <BuilderPublishTab
          exam={builder.exam}
          readiness={builder.readiness}
          isDraft={builder.isDraft}
          saving={builder.saving}
          onPublish={builder.publish}
          onUnpublish={builder.unpublish}
          unpublishPending={builder.unpublishPending}
          onSubmitForReview={builder.submitForReview}
          submitPending={builder.submitPending}
          onApprove={builder.approveReview}
          approvePending={builder.approvePending}
          onReject={builder.rejectReview}
          rejectPending={builder.rejectPending}
        />
      )}
    </PageShell>
  );
}
