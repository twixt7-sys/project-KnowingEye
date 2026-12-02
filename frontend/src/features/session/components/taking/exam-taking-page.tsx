import { AlertTriangle, Loader2 } from "@/shared/icons";
import { useEffect } from "react";

import { Button } from "@/shared/components/ui/button";

import { ExamPausedOverlay } from "@/features/session/components/taking/exam-paused-overlay";
import { ExamTerminatedScreen } from "@/features/session/components/taking/exam-terminated-screen";
import { FocusShell } from "@/features/session/components/taking/focus-shell";
import { ProctoringDock } from "@/features/session/components/taking/proctoring-dock";
import { QuestionNavigator } from "@/features/session/components/taking/question-navigator";
import { QuestionPanel } from "@/features/session/components/taking/question-panel";
import { useExamTaking } from "@/features/session/hooks/use-exam-taking";

export function ExamTakingPage() {
  const {
    navigate,
    loading,
    error,
    submitting,
    session,
    attempt,
    paused,
    terminated,
    pauseReason,
    questions,
    sections,
    activeQuestion,
    currentQuestion,
    setCurrentQuestion,
    answeredCount,
    progress,
    flaggedCount,
    showSubmitModal,
    setShowSubmitModal,
    monitoring,
    monitoringEnabled,
    disableCopyPaste,
    webcamActive,
    behaviorAlerts,
    tabSwitchWarning,
    feedOpen,
    setFeedOpen,
    enrolling,
    enrollMessage,
    dockPosition,
    setMonitoringDockPosition,
    handleReEnroll,
    handleAnswerSelect,
    toggleFlag,
    handleSubmit,
  } = useExamTaking();

  // Submit confirmation: Escape dismisses it and focus moves into it while it is open.
  useEffect(() => {
    if (!showSubmitModal) return;
    document.getElementById("submit-exam-continue")?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowSubmitModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showSubmitModal, setShowSubmitModal]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4" />
          <p className="text-lg">Starting your exam session...</p>
        </div>
      </div>
    );
  }

  // Checked before the error screen: a submit that raced the termination fails
  // too, and "Error Loading Exam" is the wrong thing to tell someone whose exam
  // was ended on purpose.
  if (terminated) {
    return (
      <ExamTerminatedScreen
        examTitle={session?.exam?.title}
        onExit={() => navigate("/examinee")}
      />
    );
  }

  if (error || !session || !activeQuestion) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-full max-w-md rounded-2xl bg-card p-8 text-center shadow-sm ring-1 ring-border/50">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-status-alert/12 text-status-alert">
            <AlertTriangle className="h-8 w-8" />
          </div>
          <h2 className="text-2xl font-semibold mb-2">Error Loading Exam</h2>
          <p className="text-muted-foreground mb-4">{error}</p>
          <Button type="button" onClick={() => navigate("/examinee")} className="px-6">
            Return to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  const activeAnswer = attempt.answers[activeQuestion.id]?.answer_text ?? "";

  // While a proctor has the exam paused the exam stays mounted (the camera feed
  // lives in it) but is inert - not focusable or editable - behind the overlay.
  // React 18 has no boolean `inert` prop, so it goes in as a plain attribute.
  // Inert behind the pause overlay and behind the submit confirmation (aria-modal alone does not trap Tab).
  const behindOverlay = paused || showSubmitModal;
  const inertProps = behindOverlay ? ({ inert: "" } as Record<string, string>) : {};

  return (
    <FocusShell
      monitoringEnabled={monitoringEnabled}
      disableCopyPaste={disableCopyPaste}
      webcamActive={webcamActive}
      behaviorAlerts={behaviorAlerts}
      tabSwitchWarning={tabSwitchWarning}
      timeRemaining={attempt.timeRemaining}
      paused={paused}
      submitting={submitting}
      onSubmitClick={() => setShowSubmitModal(true)}
    >
      {paused && (
        <ExamPausedOverlay reason={pauseReason} secondsRemaining={attempt.timeRemaining} />
      )}

      <div
        className="container mx-auto px-4 py-6"
        aria-hidden={behindOverlay || undefined}
        {...inertProps}
      >
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-3">
            <QuestionPanel
              question={activeQuestion}
              questionIndex={currentQuestion}
              totalQuestions={questions.length}
              sectionTitle={
                activeQuestion.section != null
                  ? (sections.find((s) => s.id === activeQuestion.section)?.title ?? null)
                  : null
              }
              answer={attempt.answers[activeQuestion.id]}
              answerText={activeAnswer}
              submitting={submitting}
              onAnswerChange={(answer) => handleAnswerSelect(activeQuestion.id, answer)}
              onToggleFlag={() => toggleFlag(activeQuestion.id)}
              onPrevious={() => setCurrentQuestion(Math.max(0, currentQuestion - 1))}
              onNext={() =>
                setCurrentQuestion(Math.min(questions.length - 1, currentQuestion + 1))
              }
              onSubmitClick={() => setShowSubmitModal(true)}
            />
          </div>

          <div className="lg:col-span-1">
            <QuestionNavigator
              questions={questions}
              sections={sections}
              currentQuestion={currentQuestion}
              answers={attempt.answers}
              answeredCount={answeredCount}
              progress={progress}
              flaggedCount={flaggedCount}
              autosaveStatus={attempt.autosaveStatus}
              onSelectQuestion={setCurrentQuestion}
              belowProgress={
                monitoringEnabled && dockPosition === "inline" ? (
                  <ProctoringDock
                    monitoring={monitoring}
                    webcamActive={webcamActive}
                    feedOpen={feedOpen}
                    onFeedOpenChange={setFeedOpen}
                    dockPosition={dockPosition}
                    onDockPositionChange={setMonitoringDockPosition}
                    enrolling={enrolling}
                    enrollMessage={enrollMessage}
                    onReEnroll={() => void handleReEnroll()}
                  />
                ) : null
              }
            />
          </div>
        </div>
      </div>

      {monitoringEnabled && dockPosition !== "inline" && (
        <ProctoringDock
          monitoring={monitoring}
          webcamActive={webcamActive}
          feedOpen={feedOpen}
          onFeedOpenChange={setFeedOpen}
          dockPosition={dockPosition}
          onDockPositionChange={setMonitoringDockPosition}
          enrolling={enrolling}
          enrollMessage={enrollMessage}
          onReEnroll={() => void handleReEnroll()}
        />
      )}

      {showSubmitModal && !paused && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowSubmitModal(false)}
        >
          {/* biome-ignore lint/a11y/useSemanticElements: styled modal card; a native <dialog> would change focus/backdrop behaviour */}
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="submit-exam-title"
            className="w-full max-w-md rounded-2xl bg-card p-6 shadow-xl ring-1 ring-border/50"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-center mb-6">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <AlertTriangle className="h-8 w-8" />
              </div>
              <h3 id="submit-exam-title" className="text-2xl font-semibold mb-2">
                Submit Exam?
              </h3>
              <p className="text-muted-foreground">
                Are you sure you want to submit your exam? This action cannot be undone.
              </p>
            </div>

            <div className="mb-6 rounded-xl bg-muted/50 p-4 ring-1 ring-border/40">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Answered:</span>
                  <div className="font-medium">
                    {answeredCount}/{questions.length}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Unanswered:</span>
                  <div className="font-medium text-status-watch">
                    {questions.length - answeredCount}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <Button
                type="button"
                id="submit-exam-continue"
                variant="outline"
                onClick={() => setShowSubmitModal(false)}
                className="h-11 flex-1"
              >
                Continue Exam
              </Button>
              <Button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={submitting}
                className="h-11 flex-1"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Submit Now"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </FocusShell>
  );
}
