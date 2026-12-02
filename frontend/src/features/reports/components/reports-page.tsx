import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle,
  ClipboardCheck,
  Download,
  Eye,
  Flag,
  Search,
  TrendingUp,
  XCircle,
} from "@/shared/icons";
import { useQuery } from "@tanstack/react-query";
import { BarChart, DonutChart, LineChart } from "@tremor/react";
import { type ReactNode, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { formatApiError } from "@/core/config/api";
import { useAuth } from "@/core/providers/auth-provider";
import { downloadSessionsCsv, downloadSessionsPdf } from "@/features/reports/api/reports-api";
import { IntegrityReportSection } from "@/features/reports/components/integrity-report-section";
import { SchoolYearSection } from "@/features/reports/components/school-year-section";
import { reportsQueries } from "@/features/reports/queries/queries";
import { CapsuleSelector } from "@/shared/components/common/capsule-selector";
import { DataTablePagination } from "@/shared/components/common/data-table-pagination";
import { ScrollableDataTable } from "@/shared/components/common/scrollable-data-table";
import { PageHeader } from "@/shared/components/layout/page-header";
import { PageShell } from "@/shared/components/layout/page-shell";
import { SectionPanel } from "@/shared/components/layout/section-panel";
import { StatCard } from "@/shared/components/layout/stat-card";
import { ChartCard } from "@/shared/components/patterns/chart-card";
import { TableLoadingRow } from "@/shared/components/patterns/loading-state";
import { MetricCard } from "@/shared/components/patterns/metric-card";
import { Button } from "@/shared/components/ui/button";
import { useDebounce } from "@/shared/hooks/use-debounce";
import { usePagination } from "@/shared/hooks/use-pagination";
import { cardEnterAt, useMotionSafe } from "@/shared/lib/motion";
import { motion } from "motion/react";

const VIEWS = [
  { key: "overview", label: "Overview" },
  { key: "integrity", label: "Integrity" },
  { key: "school-years", label: "School years" },
] as const;

const SESSION_STATUS_TONE: Record<string, string> = {
  completed: "bg-status-safe/12 text-status-safe",
  in_progress: "bg-primary/10 text-primary",
  paused: "bg-status-watch/12 text-status-watch",
  terminated: "bg-status-alert/12 text-status-alert",
};

type ReportsView = (typeof VIEWS)[number]["key"];

export function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedView = searchParams.get("view");
  const view: ReportsView = VIEWS.find((v) => v.key === requestedView)?.key ?? "overview";
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [departmentFilter, setDepartmentFilter] = useState<string>("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);
  const { can } = useAuth();
  const debouncedQuery = useDebounce(query, 300);
  const { page, pageSize, setPage, setPageSize } = usePagination(10);

  const { safe } = useMotionSafe();

  const sessionParams = {
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(departmentFilter ? { department: Number(departmentFilter) } : {}),
    ...(debouncedQuery ? { search: debouncedQuery } : {}),
    page,
    page_size: pageSize,
  };

  const summaryQuery = useQuery(reportsQueries.summary());
  const timeseriesQuery = useQuery(reportsQueries.timeseries());
  const departmentsQuery = useQuery(reportsQueries.departments());
  const sessionsQuery = useQuery(reportsQueries.sessions(sessionParams));

  const summary = summaryQuery.data ?? null;
  const series = timeseriesQuery.data ?? [];
  const departments = departmentsQuery.data ?? [];
  const sessions = sessionsQuery.data?.results ?? [];
  const sessionCount = sessionsQuery.data?.count ?? 0;
  const tableLoading = sessionsQuery.isLoading;

  const loadError =
    summaryQuery.error ?? timeseriesQuery.error ?? sessionsQuery.error ?? departmentsQuery.error;
  const displayError = error ?? (loadError ? formatApiError(loadError) : null);

  const handleExportCsv = async () => {
    setExporting("csv");
    try {
      await downloadSessionsCsv();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExporting("pdf");
    try {
      await downloadSessionsPdf();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setExporting(null);
    }
  };

  const eventsData =
    summary?.events_by_type.map((e) => ({
      name: e.event_type.replace("_", " "),
      value: e.count,
    })) ?? [];

  const departmentScoreData =
    summary?.by_department.map((d) => ({
      department: d.department_abbreviation || d.department_name,
      "Avg score": d.average_score ?? 0,
      "Pass rate": d.pass_rate ?? 0,
    })) ?? [];

  const departmentSessionsData =
    summary?.by_department.map((d) => ({
      department: d.department_abbreviation || d.department_name,
      Sessions: d.completed_sessions,
      Alerts: d.alert_count,
    })) ?? [];

  return (
    <PageShell accent="reports" enter>
      <PageHeader
        hero
        eyebrow="Examiner"
        title="Reports & analytics"
        description="KPIs, exam outcomes, and behavioral patterns across all sessions."
        actions={
          view !== "overview" || !can("reports.export") ? undefined : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={handleExportCsv} disabled={exporting !== null}>
                <Download className="h-4 w-4" />
                {exporting === "csv" ? "Exporting…" : "Export CSV"}
              </Button>
              <Button onClick={handleExportPdf} disabled={exporting !== null}>
                <Download className="h-4 w-4" />
                {exporting === "pdf" ? "Exporting…" : "Export PDF"}
              </Button>
            </div>
          )
        }
      />

      <CapsuleSelector
        id="reports-views"
        aria-label="Report views"
        className="sm:max-w-md"
        value={view}
        onChange={(key) => setSearchParams(key === "overview" ? {} : { view: key })}
        options={VIEWS.map(({ key, label }) => ({ value: key, label }))}
      />

      {view === "integrity" && <IntegrityReportSection />}
      {view === "school-years" && <SchoolYearSection />}

      {view === "overview" && (
        <>
          {displayError && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              {displayError}
            </div>
          )}

          {summary && (
            <>
              <div className="page-metrics grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-5">
                {[
                  <StatCard
                    key="total"
                    className="h-full"
                    accent="reports"
                    label="Total sessions"
                    value={String(summary.total_sessions)}
                    icon={Activity}
                  />,
                  <StatCard
                    key="active"
                    className="h-full"
                    label="Active now"
                    value={String(summary.active_sessions)}
                    icon={BarChart3}
                    tone="success"
                  />,
                  <StatCard
                    key="avg"
                    className="h-full"
                    accent="reports"
                    label="Average score"
                    value={
                      summary.average_score != null ? `${summary.average_score.toFixed(1)}%` : "-"
                    }
                    icon={TrendingUp}
                  />,
                  <StatCard
                    key="ebi"
                    className="h-full"
                    label="Average EBI"
                    value={summary.average_ebi != null ? `${summary.average_ebi.toFixed(1)}%` : "-"}
                    icon={Eye}
                    tone={
                      summary.average_ebi != null && summary.average_ebi < 80
                        ? "warning"
                        : "success"
                    }
                    hint={
                      summary.ebi_session_count
                        ? `Exam Behavior Index across ${summary.ebi_session_count} monitored session${
                            summary.ebi_session_count === 1 ? "" : "s"
                          }`
                        : "Exam Behavior Index — equal-weight mean of the monitoring indicators"
                    }
                  />,
                  <StatCard
                    key="pass"
                    className="h-full"
                    label="Pass rate"
                    value={summary.pass_rate != null ? `${summary.pass_rate.toFixed(1)}%` : "-"}
                    icon={CheckCircle}
                    tone={
                      summary.pass_rate != null && summary.pass_rate >= 60 ? "success" : "warning"
                    }
                  />,
                ].map((card, i) => (
                  <motion.div key={card.key} {...safe(cardEnterAt(i))} className="min-w-0">
                    {card}
                  </motion.div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
                <MetricTile
                  label="Flagged candidates"
                  value={summary.flagged_candidates ?? 0}
                  tone="danger"
                  hint="Alerted or terminated"
                  icon={<Flag className="h-4 w-4" />}
                />
                <MetricTile
                  label="Terminated sessions"
                  value={summary.terminated_sessions}
                  tone="danger"
                  icon={<XCircle className="h-4 w-4" />}
                />
                <MetricTile
                  label="Unresolved alerts"
                  value={summary.unresolved_alerts}
                  tone="danger"
                  icon={<AlertTriangle className="h-4 w-4" />}
                />
                <MetricTile
                  label="Resolved alerts"
                  value={summary.resolved_alerts}
                  icon={<CheckCircle className="h-4 w-4" />}
                />
                <MetricTile
                  label="Behavior events"
                  value={summary.behavior_events}
                  icon={<Activity className="h-4 w-4" />}
                />
                <MetricTile
                  label="Completed"
                  value={summary.completed_sessions}
                  tone="success"
                  icon={<ClipboardCheck className="h-4 w-4" />}
                />
              </div>
            </>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <ChartCard
              accent="reports"
              className="lg:col-span-2"
              title="Activity timeline"
              subtitle="Sessions, alerts, and behavior events over time."
            >
              <LineChart
                className="h-full"
                data={series}
                index="day"
                categories={["sessions", "alerts", "behaviors"]}
                colors={["chart-1", "status-alert", "status-watch"]}
                yAxisWidth={40}
                showAnimation
              />
            </ChartCard>

            <ChartCard
              accent="reports"
              title="Event distribution"
              subtitle="Breakdown by event type."
            >
              <DonutChart
                className="h-full"
                data={eventsData}
                index="name"
                category="value"
                colors={["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "care"]}
                showAnimation
              />
            </ChartCard>
          </div>

          <ChartCard
            accent="reports"
            title="Alerts by severity"
            subtitle="Unresolved alert volume by level."
            heightClass="h-[220px] sm:h-[240px]"
          >
            <BarChart
              className="h-full"
              data={summary?.alerts_by_severity ?? []}
              index="severity"
              categories={["count"]}
              colors={["status-watch"]}
              yAxisWidth={40}
              showAnimation
            />
          </ChartCard>

          {departmentScoreData.length > 0 && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <ChartCard
                accent="reports"
                title="Performance by department"
                subtitle="Average score and pass rate across completed sessions."
              >
                <BarChart
                  className="h-full"
                  data={departmentScoreData}
                  index="department"
                  categories={["Avg score", "Pass rate"]}
                  colors={["chart-1", "status-safe"]}
                  yAxisWidth={40}
                  showAnimation
                  valueFormatter={(v) => `${v.toFixed(0)}%`}
                />
              </ChartCard>
              <ChartCard
                accent="reports"
                title="Volume by department"
                subtitle="Completed attempts and alert volume per department."
              >
                <BarChart
                  className="h-full"
                  data={departmentSessionsData}
                  index="department"
                  categories={["Sessions", "Alerts"]}
                  colors={["chart-2", "status-alert"]}
                  yAxisWidth={40}
                  showAnimation
                />
              </ChartCard>
            </div>
          )}

          {(summaryQuery.isLoading || (summary?.by_department?.length ?? 0) > 0) && (
            <SectionPanel
              title="Department summary"
              description="Completed-session KPIs grouped by exam department."
            >
              <ScrollableDataTable>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Department</th>
                      <th className="text-right">Completed</th>
                      <th className="text-right">Avg score</th>
                      <th className="text-right">Avg EBI</th>
                      <th className="text-right">Pass rate</th>
                      <th className="text-right">Alerts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summaryQuery.isLoading && (
                      <TableLoadingRow colSpan={6} label="Loading department summary…" />
                    )}
                    {summary?.by_department.map((d) => (
                      <tr key={d.department_id ?? d.department_name}>
                        <td>
                          <div className="flex items-center gap-2">
                            <Building2 className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <p className="font-medium">{d.department_name}</p>
                              <p className="text-xs text-muted-foreground">
                                {d.department_abbreviation}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="text-right">{d.completed_sessions}</td>
                        <td className="text-right font-medium">
                          {d.average_score != null ? `${d.average_score.toFixed(1)}%` : "—"}
                        </td>
                        <td className="text-right font-medium tabular-nums">
                          {d.average_ebi != null ? `${d.average_ebi.toFixed(1)}%` : "—"}
                        </td>
                        <td className="text-right">
                          {d.pass_rate != null ? `${d.pass_rate.toFixed(1)}%` : "—"}
                        </td>
                        <td className="text-right">{d.alert_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableDataTable>
            </SectionPanel>
          )}

          <SectionPanel
            title="Session log"
            description="Search and filter completed or in-progress sessions."
            toolbar={
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1 sm:max-w-sm">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search user or exam…"
                    className="form-field w-full py-2 pl-9 pr-3 text-sm"
                  />
                </div>
                <select
                  value={departmentFilter}
                  onChange={(e) => {
                    setDepartmentFilter(e.target.value);
                    setPage(1);
                  }}
                  className="form-field text-sm sm:w-auto"
                >
                  <option value="">All departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.abbreviation} — {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="form-field text-sm sm:w-auto"
                >
                  <option value="">All statuses</option>
                  <option value="in_progress">In progress</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                  <option value="terminated">Terminated</option>
                </select>
              </div>
            }
          >
            <ScrollableDataTable>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th className="hidden sm:table-cell">Exam</th>
                    <th className="hidden md:table-cell">Dept</th>
                    <th>Status</th>
                    <th className="text-right">Score</th>
                    <th className="text-right" title="Exam Behavior Index">
                      EBI
                    </th>
                    <th className="hidden text-right md:table-cell">Alerts</th>
                    <th className="hidden text-right lg:table-cell">Events</th>
                    <th className="hidden xl:table-cell">Started</th>
                    <th className="text-right"> </th>
                  </tr>
                </thead>
                <tbody>
                  {tableLoading && <TableLoadingRow colSpan={10} label="Loading sessions…" />}
                  {sessions.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <p className="font-medium">{s.user_full_name || s.user}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground sm:hidden">
                          {s.exam_title}
                        </p>
                      </td>
                      <td className="hidden max-w-[12rem] text-sm text-muted-foreground sm:table-cell">
                        <span className="line-clamp-2">{s.exam_title}</span>
                      </td>
                      <td className="hidden text-sm text-muted-foreground md:table-cell">
                        {s.department_abbreviation ?? "—"}
                      </td>
                      <td>
                        <span
                          className={`status-pill ${SESSION_STATUS_TONE[s.status] ?? "bg-muted text-muted-foreground"}`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="text-right font-medium">
                        {s.percentage_score != null ? `${s.percentage_score.toFixed(1)}%` : "-"}
                      </td>
                      <td
                        className={`text-right font-medium tabular-nums ${
                          s.ebi_average != null && s.ebi_average < 80 ? "text-destructive" : ""
                        }`}
                      >
                        {s.ebi_average != null ? `${s.ebi_average.toFixed(0)}%` : "—"}
                      </td>
                      <td className="hidden text-right md:table-cell">
                        {s.alert_count}
                        {s.unresolved_alert_count > 0 && (
                          <span className="text-destructive"> ({s.unresolved_alert_count}!)</span>
                        )}
                      </td>
                      <td className="hidden text-right text-muted-foreground lg:table-cell">
                        {s.behavior_event_count}
                      </td>
                      <td className="hidden text-sm text-muted-foreground xl:table-cell">
                        {new Date(s.started_at).toLocaleString()}
                      </td>
                      <td className="text-right">
                        <Link to={`/monitoring/${s.id}`} className="section-link">
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {sessions.length === 0 && !tableLoading && (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-sm text-muted-foreground">
                        No sessions match the current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </ScrollableDataTable>

            <DataTablePagination
              page={page}
              pageSize={pageSize}
              totalCount={sessionCount}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              loading={tableLoading}
            />
          </SectionPanel>
        </>
      )}
    </PageShell>
  );
}

const METRIC_TONE = { default: "neutral", success: "income", danger: "expense" } as const;

function MetricTile({
  label,
  value,
  tone = "default",
  hint,
  icon,
}: {
  label: string;
  value: number;
  tone?: "default" | "success" | "danger";
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <MetricCard
      label={label}
      value={String(value)}
      hint={hint}
      icon={icon}
      tone={METRIC_TONE[tone]}
    />
  );
}
