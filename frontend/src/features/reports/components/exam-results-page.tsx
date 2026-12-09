import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Building2,
  CheckCircle,
  Clock,
  Download,
  Loader2,
  Printer,
  Target,
  TrendingUp,
  XCircle,
} from "@/shared/icons";
import { useQuery } from "@tanstack/react-query";
import { BarChart, DonutChart } from "@tremor/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";

import { formatApiError } from "@/core/config/api";
import { downloadSessionReportPdf } from "@/features/reports/api/reports-api";
import { reportsQueries } from "@/features/reports/queries/queries";
import { IrisGauge } from "@/shared/components/patterns/iris-gauge";
import { MetricCard as SharedMetricCard } from "@/shared/components/patterns/metric-card";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/components/ui/utils";
import { groupAlerts } from "@/shared/lib/alert-grouping";

function formatEventLabel(eventType: string): string {
  return eventType.replace(/_/g, " ");
}

export function ExamResultsPage() {
  const { examId } = useParams();
  const resultsQuery = useQuery(reportsQueries.examResults(examId ?? ""));

  const sessionRow = resultsQuery.data?.sessionRow ?? null;
  const behaviorSummary = resultsQuery.data?.behaviorSummary ?? [];
  const alerts = resultsQuery.data?.alerts ?? [];
  const logs = resultsQuery.data?.logs ?? [];
  const departmentAnalytics = resultsQuery.data?.departmentAnalytics ?? null;
  const responses = resultsQuery.data?.responses ?? [];
  const examineeName = resultsQuery.data?.examineeName ?? "";
  const pendingReview = sessionRow?.status === "pending_review";
  const showCorrectColumn = responses.some((r) => r.correct_answer);

  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // The print stylesheet assumes the light palette; drop dark mode for the
  // duration of the print job (covers both the button and Ctrl+P).
  useEffect(() => {
    const root = document.documentElement;
    let wasDark = false;
    const before = () => {
      wasDark = root.classList.contains("dark");
      if (wasDark) root.classList.remove("dark");
    };
    const after = () => {
      if (wasDark) root.classList.add("dark");
      wasDark = false;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  const handlePrint = useCallback(() => window.print(), []);

  const handleDownload = useCallback(async () => {
    if (!sessionRow) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      const slug = sessionRow.exam_title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      await downloadSessionReportPdf(
        sessionRow.id,
        `exam-report-${slug || sessionRow.exam_id}.pdf`,
      );
    } catch (err) {
      setDownloadError(formatApiError(err, "Could not generate the report PDF."));
    } finally {
      setDownloading(false);
    }
  }, [sessionRow]);

  const loading = resultsQuery.isLoading;
  const error =
    resultsQuery.error != null
      ? formatApiError(resultsQuery.error, "Failed to load results.")
      : null;

  const eventChartData = useMemo(
    () =>
      behaviorSummary.map((row) => ({
        name: formatEventLabel(row.event_type),
        Events: row.count,
      })),
    [behaviorSummary],
  );

  const alertSeverityData = useMemo(() => {
    const counts: Record<string, number> = { low: 0, medium: 0, high: 0 };
    for (const alert of alerts) {
      const key = alert.severity in counts ? alert.severity : "medium";
      counts[key] += 1;
    }
    return Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([severity, count]) => ({
        name: severity.charAt(0).toUpperCase() + severity.slice(1),
        value: count,
      }));
  }, [alerts]);

  const alertGroups = useMemo(
    () =>
      groupAlerts(alerts, {
        keyOf: (a) => a.alert_type,
        typeOf: (a) => a.alert_type,
        severityOf: (a) => a.severity,
        messageOf: (a) => a.message || a.alert_type,
        timeOf: (a) => a.created_at,
      }),
    [alerts],
  );

  const scoreComparisonData = useMemo(() => {
    if (!sessionRow || !departmentAnalytics) return [];
    const yourScore = sessionRow.percentage_score;
    return [
      { label: "Your score", Score: yourScore ?? 0 },
      { label: "Exam average", Score: departmentAnalytics.exam_average_score ?? 0 },
      {
        label: `${departmentAnalytics.department_abbreviation} avg`,
        Score: departmentAnalytics.department_average_score ?? 0,
      },
    ];
  }, [sessionRow, departmentAnalytics]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const passed = sessionRow?.passed;
  const score = sessionRow?.percentage_score;

  return (
    <div className="print-root pb-6">
      <div className="mx-auto w-full max-w-5xl">
        <Link
          to="/examinee"
          className="print-hidden mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>

        {error && (
          <div className="mb-6 rounded-2xl bg-destructive/5 px-4 py-3 text-sm text-destructive ring-1 ring-destructive/30">
            {error}
          </div>
        )}

        {downloadError && (
          <div className="print-hidden mb-6 rounded-2xl bg-destructive/5 px-4 py-3 text-sm text-destructive ring-1 ring-destructive/30">
            {downloadError}
          </div>
        )}

        {sessionRow && (
          <>
            <div className="print-only mb-6 border-b border-border pb-3 text-sm">
              <p className="text-base font-semibold">Knowing Eye - Examinee Exam Report</p>
              <p>
                Examinee: <span className="font-medium">{examineeName}</span> ({sessionRow.user})
              </p>
              <p>Printed {new Date().toLocaleString()}</p>
            </div>

            <div className="print-hidden mb-6 flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={handlePrint}>
                <Printer className="h-4 w-4" />
                Print report
              </Button>
              <Button onClick={handleDownload} disabled={downloading}>
                {downloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {downloading ? "Generating..." : "Download PDF"}
              </Button>
            </div>

            <header
              className={cn(
                "relative mb-6 overflow-hidden rounded-3xl bg-card p-5 shadow-sm ring-1 sm:p-6 print:shadow-none print:ring-zinc-300",
                passed ? "ring-status-safe/30" : "ring-border/50",
              )}
            >
              <div
                aria-hidden
                className={cn(
                  "pointer-events-none absolute -left-12 -top-12 h-44 w-44 rounded-full [mask-image:radial-gradient(closest-side,#000,transparent)] print:hidden",
                  passed ? "bg-status-safe/15" : "bg-primary/10",
                )}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -bottom-16 -right-12 h-40 w-40 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--secondary)_14%,transparent),transparent)] print:hidden"
              />
              <div className="relative flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="page-eyebrow">Exam results</p>
                  <h1 className="mb-2 text-3xl font-bold tracking-tight">
                    {sessionRow.exam_title}
                  </h1>
                  <p className="text-muted-foreground">
                    Submitted{" "}
                    {sessionRow.submitted_at
                      ? new Date(sessionRow.submitted_at).toLocaleString()
                      : "—"}
                    {departmentAnalytics && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                        <Building2 className="h-3 w-3" />
                        {departmentAnalytics.department_name}
                      </span>
                    )}
                  </p>
                </div>
                <div className="min-w-[10rem] rounded-2xl bg-muted/40 px-6 py-4 text-center ring-1 ring-border/40 print:bg-white print:ring-zinc-300">
                  <p className="mb-2 font-mono text-[0.65rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    Score
                  </p>
                  <IrisGauge
                    value={score ?? 0}
                    size={88}
                    className="mx-auto"
                    tone={passed == null ? "default" : passed ? "success" : "danger"}
                    sublabel={passed == null ? "Pending" : passed ? "Passed" : "Did not pass"}
                  />
                </div>
              </div>
            </header>

            <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <MetricCard
                icon={passed ? CheckCircle : XCircle}
                label="Outcome"
                value={passed == null ? "Pending" : passed ? "Passed" : "Not passed"}
                tone={passed ? "success" : passed === false ? "danger" : "default"}
              />
              <MetricCard
                icon={AlertTriangle}
                label="Alerts"
                value={String(sessionRow.unresolved_alert_count)}
                tone={sessionRow.unresolved_alert_count > 0 ? "warning" : "default"}
              />
              <MetricCard
                icon={Target}
                label="Behavior events"
                value={String(sessionRow.behavior_event_count)}
              />
              {departmentAnalytics?.percentile_in_department != null ? (
                <MetricCard
                  icon={Award}
                  label="Dept. percentile"
                  value={`${departmentAnalytics.percentile_in_department.toFixed(0)}th`}
                  tone="success"
                />
              ) : (
                <MetricCard
                  icon={TrendingUp}
                  label="Vs department"
                  value={
                    departmentAnalytics?.score_vs_department_avg != null
                      ? `${departmentAnalytics.score_vs_department_avg >= 0 ? "+" : ""}${departmentAnalytics.score_vs_department_avg.toFixed(1)}%`
                      : "—"
                  }
                  tone={
                    departmentAnalytics?.score_vs_department_avg != null &&
                    departmentAnalytics.score_vs_department_avg >= 0
                      ? "success"
                      : "default"
                  }
                />
              )}
            </div>

            {departmentAnalytics && scoreComparisonData.length > 0 && (
              <section className={sectionCard("mb-6")}>
                <div className="mb-1 flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" />
                  <h2 className="font-semibold">Department performance</h2>
                </div>
                <p className="mb-4 text-sm text-muted-foreground">
                  How your score compares with others in{" "}
                  <span className="font-medium text-foreground">
                    {departmentAnalytics.department_name}
                  </span>{" "}
                  ({departmentAnalytics.department_completed_sessions} completed attempts
                  department-wide, {departmentAnalytics.exam_completed_sessions} on this exam).
                </p>
                <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <CompareTile
                    label="Your score"
                    value={score != null ? `${score.toFixed(1)}%` : "—"}
                    highlight
                  />
                  <CompareTile
                    label="Exam average"
                    value={
                      departmentAnalytics.exam_average_score != null
                        ? `${departmentAnalytics.exam_average_score.toFixed(1)}%`
                        : "—"
                    }
                  />
                  <CompareTile
                    label={`${departmentAnalytics.department_abbreviation} average`}
                    value={
                      departmentAnalytics.department_average_score != null
                        ? `${departmentAnalytics.department_average_score.toFixed(1)}%`
                        : "—"
                    }
                  />
                </div>
                <BarChart
                  className="h-56"
                  data={scoreComparisonData}
                  index="label"
                  categories={["Score"]}
                  colors={["chart-1"]}
                  yAxisWidth={48}
                  showAnimation
                  valueFormatter={(v) => `${v.toFixed(0)}%`}
                />
                <div className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div className="rounded-xl bg-muted/40 px-4 py-3">
                    <p className="text-muted-foreground">Department pass rate</p>
                    <p className="text-lg font-semibold">
                      {departmentAnalytics.department_pass_rate != null
                        ? `${departmentAnalytics.department_pass_rate.toFixed(1)}%`
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/40 px-4 py-3">
                    <p className="text-muted-foreground">Exam pass rate</p>
                    <p className="text-lg font-semibold">
                      {departmentAnalytics.exam_pass_rate != null
                        ? `${departmentAnalytics.exam_pass_rate.toFixed(1)}%`
                        : "—"}
                    </p>
                  </div>
                </div>
              </section>
            )}

            <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {eventChartData.length > 0 && (
                <section className={sectionCard()}>
                  <h2 className="mb-1 font-semibold">Behavior events</h2>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Flags recorded during your session.
                  </p>
                  <BarChart
                    className="h-56"
                    data={eventChartData}
                    index="name"
                    categories={["Events"]}
                    colors={["status-watch"]}
                    yAxisWidth={140}
                    showAnimation
                    layout="vertical"
                  />
                </section>
              )}

              {alertSeverityData.length > 0 && (
                <section className={sectionCard()}>
                  <h2 className="mb-1 font-semibold">Alert severity</h2>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Distribution of proctoring alerts.
                  </p>
                  <DonutChart
                    className="h-56"
                    data={alertSeverityData}
                    index="name"
                    category="value"
                    colors={["status-safe", "status-watch", "status-alert"]}
                    showAnimation
                  />
                </section>
              )}
            </div>

            {alertGroups.length > 0 && (
              <section className={sectionCard("mb-6")}>
                <h2 className="mb-4 font-semibold">Alerts ({alerts.length})</h2>
                <ul className="space-y-2 text-sm">
                  {alertGroups.slice(0, 10).map((g) => (
                    <li
                      key={g.key}
                      className="flex items-start gap-2 rounded-xl bg-muted/30 px-3 py-2"
                    >
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <span>
                        <span className="font-medium capitalize">[{g.severity}]</span> {g.message}
                        {g.count > 1 && (
                          <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                            ×{g.count}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {logs.length > 0 && (
              <section className={sectionCard()}>
                <h2 className="mb-4 font-semibold">Recent behavior events</h2>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  {logs.slice(0, 15).map((log) => (
                    <li key={log.id} className="flex justify-between gap-4">
                      <span className="capitalize">{formatEventLabel(log.event_type)}</span>
                      <span className="shrink-0">
                        score {log.score != null ? (log.score * 100).toFixed(0) : "—"}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {responses.length > 0 && (
              <section className={sectionCard("mb-6 mt-6")}>
                <h2 className="mb-1 font-semibold">Your answers</h2>
                {pendingReview && (
                  <p className="mb-3 text-sm text-muted-foreground">
                    Some answers are awaiting manual grading; results will appear once grading is
                    complete.
                  </p>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="font-mono text-[0.65rem] uppercase tracking-[0.12em] text-muted-foreground">
                      <tr className="border-b border-border">
                        <th className="py-2 pr-3">#</th>
                        <th className="py-2 pr-3">Question</th>
                        <th className="py-2 pr-3">Your answer</th>
                        {showCorrectColumn && <th className="py-2 pr-3">Correct answer</th>}
                        <th className="py-2 pr-3">Result</th>
                        <th className="py-2 text-right">Points</th>
                      </tr>
                    </thead>
                    <tbody>
                      {responses.map((r, i) => {
                        const graded = !pendingReview && r.is_correct != null;
                        return (
                          <tr key={r.id} className="border-b border-border/60 align-top">
                            <td className="py-2 pr-3 text-muted-foreground">{i + 1}</td>
                            <td className="py-2 pr-3">{r.question_text ?? "—"}</td>
                            <td className="whitespace-pre-wrap py-2 pr-3">
                              {r.answer_text || (
                                <span className="text-muted-foreground">(no answer)</span>
                              )}
                            </td>
                            {showCorrectColumn && (
                              <td className="py-2 pr-3">{r.correct_answer || "—"}</td>
                            )}
                            <td className="py-2 pr-3">
                              {graded ? (
                                r.is_correct ? (
                                  <span className="text-status-safe">Correct</span>
                                ) : (
                                  <span className="text-status-alert">Incorrect</span>
                                )
                              ) : (
                                <span className="text-muted-foreground">Pending</span>
                              )}
                            </td>
                            <td className="py-2 text-right tabular-nums">
                              {!pendingReview && r.points_awarded != null ? r.points_awarded : "—"}
                              {r.points != null && ` / ${r.points}`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {!behaviorSummary.length && !alerts.length && !logs.length && (
              <section className={sectionCard("p-8 text-center text-muted-foreground")}>
                No proctoring events were recorded for this session.
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Theria card surface for a results section; print.css flattens `section` for paper. */
function sectionCard(extra?: string) {
  return cn(
    "rounded-2xl bg-card p-6 shadow-sm ring-1 ring-border/50 print:shadow-none print:ring-zinc-300",
    extra,
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  tone = "default",
}: {
  icon: typeof Award;
  label: string;
  value: string;
  tone?: "default" | "success" | "warning" | "danger";
}) {
  const metricTone = {
    default: "neutral",
    success: "income",
    warning: "watch",
    danger: "expense",
  } as const;
  return (
    <SharedMetricCard
      label={label}
      value={value}
      tone={metricTone[tone]}
      icon={<Icon className="h-4 w-4" weight="duotone" />}
      className="print:shadow-none print:ring-zinc-300"
    />
  );
}

function CompareTile({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl px-4 py-3 ${
        highlight ? "bg-primary/10 ring-1 ring-primary/25" : "bg-muted/40"
      }`}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}
