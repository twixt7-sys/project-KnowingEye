import { AlertCircle, Camera, CameraOff, Sparkles } from "@/shared/icons";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router";

import { formatApiError } from "@/core/config/api";
import { brand } from "@/core/config/brand";
import { useAuth } from "@/core/providers/auth-provider";
import { StudentAvailableExams } from "@/features/dashboard/components/student-available-exams";
import { StudentCompletedExams } from "@/features/dashboard/components/student-completed-exams";
import { type DashboardExam, isTakeable } from "@/features/dashboard/lib/student-exams";
import { dashboardQueries } from "@/features/dashboard/queries/queries";
import { PageShell } from "@/shared/components/layout/page-shell";
import { StatCard } from "@/shared/components/layout/stat-card";
import { Button } from "@/shared/components/ui/button";

function timeOfDayGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const todayStamp = new Date().toLocaleDateString("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
});

export function StudentDashboardPage() {
  const [showExamInstructions, setShowExamInstructions] = useState(false);
  const [selectedExam, setSelectedExam] = useState<DashboardExam | null>(null);
  const { user } = useAuth();

  const examsQuery = useQuery(dashboardQueries.studentExams());

  const availableExams = useMemo(
    () => (examsQuery.data ?? []).filter(isTakeable),
    [examsQuery.data],
  );

  const proctoredCount = useMemo(
    () => availableExams.filter((e) => e.monitoring_enabled !== false).length,
    [availableExams],
  );

  const loading = examsQuery.isLoading;
  const error =
    examsQuery.error != null ? formatApiError(examsQuery.error, "Could not load exams") : null;

  const handleStartExam = (exam: DashboardExam) => {
    setSelectedExam(exam);
    setShowExamInstructions(true);
  };

  return (
    <PageShell accent="home" enter>
      {/* Hero greeting card - warm, personal, wellness-toned */}
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-secondary/10 via-card to-card p-5 shadow-sm ring-1 ring-border/50 sm:p-6">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-12 -top-12 h-44 w-44 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--primary)_14%,transparent),transparent)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-16 -right-12 h-40 w-40 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--care)_14%,transparent),transparent)]"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
          <div className="min-w-0">
            <p className="kicker">{brand.departmentName}</p>
            <h1 className="mt-2 font-serif text-2xl font-semibold tracking-tight sm:text-[1.75rem]">
              {timeOfDayGreeting()}, {user?.username ?? "there"}
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
              {loading ? (
                "Checking for your exams…"
              ) : availableExams.length > 0 ? (
                <>
                  You have{" "}
                  <strong className="font-semibold text-foreground">
                    {availableExams.length} exam{availableExams.length === 1 ? "" : "s"}
                  </strong>{" "}
                  ready to take. Breathe, settle in, and start when you feel prepared.
                </>
              ) : (
                "Nothing is due right now — a good moment to rest and review."
              )}
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:items-end">
            {!loading && (
              <div className="grid grid-cols-2 gap-2.5 sm:flex">
                <StatCard
                  compact
                  icon={Camera}
                  label="Proctored"
                  value={String(proctoredCount)}
                  accent="home"
                  className="sm:min-w-[8rem]"
                />
                <StatCard
                  compact
                  icon={CameraOff}
                  label="Open"
                  value={String(availableExams.length - proctoredCount)}
                  className="sm:min-w-[8rem]"
                />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground">
                {todayStamp}
              </p>
              <p className="inline-flex items-center gap-1.5 rounded-full border border-care/30 bg-care/10 px-2.5 py-1 font-mono text-[0.65rem] uppercase tracking-[0.12em] text-care">
                <Sparkles className="h-3 w-3" />
                You've got this
              </p>
            </div>
          </div>
        </div>
      </section>

      <StudentAvailableExams
        exams={availableExams}
        loading={loading}
        fetching={examsQuery.isFetching}
        error={error}
        onStart={handleStartExam}
      />

      <StudentCompletedExams />

      {showExamInstructions && selectedExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-card p-6 shadow-xl ring-1 ring-border/50">
            <p className="kicker">Before you begin</p>
            <h3 className="mt-1.5 font-serif text-xl font-semibold tracking-tight">
              {selectedExam.title}
            </h3>
            <ul className="mt-4 list-inside list-disc space-y-2 text-sm text-muted-foreground">
              {selectedExam.monitoringEnabled ? (
                <>
                  <li>Enable your webcam and stay in frame</li>
                  <li>Do not switch tabs during the session</li>
                  <li>Behavior monitoring stays active throughout</li>
                </>
              ) : (
                <>
                  <li>No webcam or identity check is required</li>
                  <li>Read each question carefully before answering</li>
                  <li>You can flag questions to revisit before submitting</li>
                </>
              )}
              <li>Duration: {selectedExam.duration}</li>
            </ul>
            {selectedExam.monitoringEnabled && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-status-watch/10 p-3 ring-1 ring-status-watch/25">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-watch" />
                <p className="text-sm text-status-watch">
                  Suspicious activity may be flagged for examiner review.
                </p>
              </div>
            )}
            <div className="mt-6 flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setShowExamInstructions(false)}
              >
                Cancel
              </Button>
              <Button asChild className="flex-1">
                <Link
                  to={`/examinee/exam/${selectedExam.id}/setup`}
                  onClick={() => setShowExamInstructions(false)}
                >
                  Begin exam
                </Link>
              </Button>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}
