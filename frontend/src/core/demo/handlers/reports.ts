import type {
  DepartmentAnalyticsRow,
  IntegrityExamRow,
  IntegrityReport,
  IntegritySessionRow,
  IntegritySessionsResponse,
  OutcomeMetrics,
  ReportSummary,
  SchoolYearDetail,
  SchoolYearReport,
  SessionReportRow,
} from "@/shared/types/api";
import { makePdf } from "../files";
import {
  type Ctx,
  type DemoReply,
  fail,
  isStaff,
  notFound,
  ok,
  paginate,
  requirePermission,
  toInt,
} from "../http";
import {
  SCHOOL_YEAR_START_MONTH,
  isoAt,
  schoolYearLabel,
  schoolYearOf,
  schoolYearPeriod,
} from "../logic";
import { round1, round2 } from "../prng";
import { type Route, route } from "../route";
import type { DemoSession, DemoStore } from "../store";
import {
  behaviorLogsFor,
  behaviorSummaryFor,
  departmentAnalytics,
  ebiBlock,
  eventTotal,
  examById,
  fullName,
  sessionById,
  sessionPayload,
  sessionReportRows,
  userById,
} from "../views";

/** Sessions the requester may see: staff all, an examinee only their own. */
function visibleSessions(ctx: Ctx): DemoSession[] {
  return ctx.store.sessions.filter(
    (s) => s.status !== "setup" && (isStaff(ctx.user) || s.user_id === ctx.user.id),
  );
}

const avg = (values: number[]): number | null =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

function deptOf(store: DemoStore, session: DemoSession) {
  const exam = examById(store, session.exam_id);
  const id = exam?.department_ids[0];
  return id === undefined ? undefined : store.departments.find((d) => d.id === id);
}

// --- summary --------------------------------------------------------------------

const summary = (ctx: Ctx): DemoReply => {
  const sessions = visibleSessions(ctx);
  const ids = new Set(sessions.map((s) => s.id));
  const alerts = ctx.store.alerts.filter((a) => ids.has(a.session));
  const completed = sessions.filter((s) => s.status === "completed");
  const terminated = sessions.filter((s) => s.status === "terminated");
  const flagged = sessions.filter(
    (s) => s.status === "terminated" || alerts.some((a) => a.session === s.id),
  );
  const monitored = sessions.filter((s) => s.ebi_average !== null || s.live);

  const bySeverity = new Map<string, number>();
  for (const a of alerts) bySeverity.set(a.severity, (bySeverity.get(a.severity) ?? 0) + 1);
  const byEvent = new Map<string, number>();
  for (const s of sessions) {
    for (const [type, count] of Object.entries(s.events))
      byEvent.set(type, (byEvent.get(type) ?? 0) + (count ?? 0));
  }

  const rows = sessionReportRows(ctx.store, ctx.now);
  const ebiValues = rows
    .filter((r) => ids.has(r.id) && r.ebi_average !== null)
    .map((r) => r.ebi_average as number);

  const byDepartment: DepartmentAnalyticsRow[] = ctx.store.departments
    .map((d) => {
      const inDept = sessions.filter((s) => deptOf(ctx.store, s)?.id === d.id);
      const done = inDept.filter((s) => s.status === "completed" && s.percentage_score !== null);
      const deptIds = new Set(inDept.map((s) => s.id));
      const ebis = rows
        .filter((r) => deptIds.has(r.id) && r.ebi_average !== null)
        .map((r) => r.ebi_average as number);
      return {
        department_id: d.id,
        department_name: d.name,
        department_abbreviation: d.abbreviation,
        completed_sessions: done.length,
        average_score: done.length
          ? round1(avg(done.map((s) => s.percentage_score as number)) as number)
          : null,
        pass_rate: done.length
          ? round1((done.filter((s) => s.passed).length / done.length) * 100)
          : null,
        alert_count: alerts.filter((a) => deptIds.has(a.session)).length,
        average_ebi: ebis.length ? round2(avg(ebis) as number) : null,
      };
    })
    .filter((row) => row.completed_sessions > 0 || row.alert_count > 0);

  const scored = completed.filter((s) => s.percentage_score !== null);
  const body: ReportSummary = {
    total_sessions: sessions.length,
    active_sessions: sessions.filter((s) => s.status === "in_progress" || s.status === "paused")
      .length,
    completed_sessions: completed.length,
    terminated_sessions: terminated.length,
    flagged_sessions: flagged.length,
    flagged_candidates: new Set(flagged.map((s) => s.user_id)).size,
    unresolved_alerts: alerts.filter((a) => !a.resolved).length,
    resolved_alerts: alerts.filter((a) => a.resolved).length,
    behavior_events: sessions.reduce((sum, s) => sum + eventTotal(s), 0),
    average_score: scored.length
      ? round1(avg(scored.map((s) => s.percentage_score as number)) as number)
      : null,
    pass_rate: completed.length
      ? round1((completed.filter((s) => s.passed).length / completed.length) * 100)
      : null,
    average_ebi: ebiValues.length ? round2(avg(ebiValues) as number) : null,
    ebi_session_count: monitored.length,
    alerts_by_severity: [...bySeverity.entries()]
      .sort()
      .map(([severity, count]) => ({ severity, count })),
    events_by_type: [...byEvent.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([event_type, count]) => ({ event_type, count })),
    by_department: byDepartment,
    generated_at: isoAt(ctx.now),
  };
  return ok(body);
};

const timeseries = (ctx: Ctx): DemoReply => {
  const days = 30;
  const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const keys = Array.from({ length: days }, (_, i) =>
    dayKey(ctx.now - (days - 1 - i) * 86_400_000),
  );
  const sessionsByDay = new Map<string, number>(keys.map((k) => [k, 0]));
  const behaviorsByDay = new Map<string, number>(keys.map((k) => [k, 0]));
  const alertsByDay = new Map<string, number>(keys.map((k) => [k, 0]));
  const sessions = visibleSessions(ctx);
  const ids = new Set(sessions.map((s) => s.id));
  for (const s of sessions) {
    const key = dayKey(Date.parse(s.started_at));
    if (sessionsByDay.has(key)) {
      sessionsByDay.set(key, (sessionsByDay.get(key) ?? 0) + 1);
      behaviorsByDay.set(key, (behaviorsByDay.get(key) ?? 0) + eventTotal(s));
    }
  }
  for (const a of ctx.store.alerts) {
    if (!ids.has(a.session)) continue;
    const key = dayKey(Date.parse(a.created_at));
    if (alertsByDay.has(key)) alertsByDay.set(key, (alertsByDay.get(key) ?? 0) + 1);
  }
  const series = (map: Map<string, number>) =>
    keys.map((day) => ({ day, count: map.get(day) ?? 0 }));
  return ok({
    sessions: series(sessionsByDay),
    alerts: series(alertsByDay),
    behaviors: series(behaviorsByDay),
  });
};

// --- session list / detail -------------------------------------------------------

function filteredRows(ctx: Ctx): SessionReportRow[] {
  const q = ctx.req.query;
  const visible = new Set(visibleSessions(ctx).map((s) => s.id));
  let rows = sessionReportRows(ctx.store, ctx.now).filter((r) => visible.has(r.id));
  const status = q.get("status");
  if (status) rows = rows.filter((r) => status.split(",").includes(r.status));
  const exam = q.get("exam");
  if (exam) rows = rows.filter((r) => String(r.exam_id) === exam);
  const department = q.get("department");
  if (department) rows = rows.filter((r) => String(r.department_id) === department);
  const search = (q.get("search") ?? "").trim().toLowerCase();
  if (search) {
    rows = rows.filter((r) =>
      `${r.user_full_name} ${r.user} ${r.exam_title}`.toLowerCase().includes(search),
    );
  }
  const passed = q.get("passed");
  if (passed === "true" || passed === "false") {
    rows = rows.filter((r) => r.passed === (passed === "true"));
  }
  const ordering = q.get("ordering") ?? "-started_at";
  const desc = ordering.startsWith("-");
  const key = ordering.replace(/^-/, "") as keyof SessionReportRow;
  rows = [...rows].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    if (av === bv) return 0;
    if (av === null || av === undefined) return 1;
    if (bv === null || bv === undefined) return -1;
    const cmp =
      typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av).localeCompare(String(bv));
    return desc ? -cmp : cmp;
  });
  return rows;
}

const listSessionReports = (ctx: Ctx): DemoReply =>
  ok(paginate(filteredRows(ctx), ctx.req.query, 20));

const sessionReport = (ctx: Ctx): DemoReply => {
  const session = sessionById(ctx.store, String(ctx.params[0]));
  if (!session || (!isStaff(ctx.user) && session.user_id !== ctx.user.id))
    notFound("Session not found.");
  const found = session as DemoSession;
  const logs = behaviorLogsFor(ctx.store, found);
  const alerts = ctx.store.alerts
    .filter((a) => a.session === found.id)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return ok({
    session: sessionPayload(ctx.store, found, ctx.user, ctx.now),
    exam_behavior_index: ebiBlock(found),
    behavior_summary: behaviorSummaryFor(found),
    behavior_logs: logs,
    alerts,
    department_analytics: departmentAnalytics(ctx.store, found),
  });
};

// --- integrity / school years ------------------------------------------------------

interface Scope {
  exam: number | null;
  department: number | null;
  schoolYear: number | null;
}

function scopeOf(ctx: Ctx): Scope {
  const q = ctx.req.query;
  const num = (key: string) => (q.get(key) ? toInt(q.get(key), 0) || null : null);
  return {
    exam: num("exam"),
    department: num("department"),
    schoolYear: q.get("school_year") ? toInt(q.get("school_year")) : null,
  };
}

function scopedSessions(ctx: Ctx, scope: Scope): DemoSession[] {
  return visibleSessions(ctx).filter((s) => {
    if (scope.exam && s.exam_id !== scope.exam) return false;
    if (scope.department && deptOf(ctx.store, s)?.id !== scope.department) return false;
    if (
      scope.schoolYear !== null &&
      schoolYearOf(Date.parse(s.submitted_at ?? s.started_at)) !== scope.schoolYear
    )
      return false;
    return true;
  });
}

function rollup(store: DemoStore, sessions: DemoSession[]) {
  const ids = new Set(sessions.map((s) => s.id));
  const alerts = store.alerts.filter((a) => ids.has(a.session));
  const byType: Record<string, number> = {};
  const bySeverity: Record<string, number> = {};
  for (const a of alerts) {
    byType[a.alert_type] = (byType[a.alert_type] ?? 0) + 1;
    bySeverity[a.severity] = (bySeverity[a.severity] ?? 0) + 1;
  }
  return {
    alert_count: alerts.length,
    unresolved_alerts: alerts.filter((a) => !a.resolved).length,
    alerts_by_type: byType,
    alerts_by_severity: bySeverity,
  };
}

const rate = (part: number, whole: number): number | null =>
  whole ? round1((part / whole) * 100) : null;

function isFlagged(store: DemoStore, session: DemoSession): boolean {
  return session.status === "terminated" || store.alerts.some((a) => a.session === session.id);
}

const integrity = (ctx: Ctx): DemoReply => {
  const scope = scopeOf(ctx);
  const sessions = scopedSessions(ctx, scope);
  const flagged = sessions.filter((s) => isFlagged(ctx.store, s));
  const candidates = new Set(sessions.map((s) => s.user_id));
  const flaggedCandidates = new Set(flagged.map((s) => s.user_id));
  const byExam: IntegrityExamRow[] = [];
  for (const examId of new Set(sessions.map((s) => s.exam_id))) {
    const exam = examById(ctx.store, examId);
    if (!exam) continue;
    const inExam = sessions.filter((s) => s.exam_id === examId);
    const flaggedInExam = inExam.filter((s) => isFlagged(ctx.store, s));
    const dept = ctx.store.departments.find((d) => d.id === exam.department_ids[0]);
    byExam.push({
      exam_id: exam.id,
      exam_title: exam.title,
      department_id: dept?.id ?? null,
      department_name: dept?.name ?? null,
      department_abbreviation: dept?.abbreviation ?? null,
      sessions: inExam.length,
      candidates: new Set(inExam.map((s) => s.user_id)).size,
      flagged_sessions: flaggedInExam.length,
      flagged_candidates: new Set(flaggedInExam.map((s) => s.user_id)).size,
      candidate_flag_rate: rate(
        new Set(flaggedInExam.map((s) => s.user_id)).size,
        new Set(inExam.map((s) => s.user_id)).size,
      ),
      terminated_sessions: inExam.filter((s) => s.status === "terminated").length,
      ...rollup(ctx.store, inExam),
    });
  }
  byExam.sort(
    (a, b) =>
      b.flagged_candidates - a.flagged_candidates || a.exam_title.localeCompare(b.exam_title),
  );
  const body: IntegrityReport = {
    totals: {
      sessions: sessions.length,
      candidates: candidates.size,
      flagged_sessions: flagged.length,
      flagged_candidates: flaggedCandidates.size,
      terminated_sessions: sessions.filter((s) => s.status === "terminated").length,
      candidate_flag_rate: rate(flaggedCandidates.size, candidates.size),
      ...rollup(ctx.store, sessions),
    },
    by_exam: byExam,
    filters: {
      exam_id: scope.exam,
      department_id: scope.department,
      school_year: scope.schoolYear,
    },
    school_year_start_month: SCHOOL_YEAR_START_MONTH,
    generated_at: isoAt(ctx.now),
  };
  return ok(body);
};

const integritySessions = (ctx: Ctx): DemoReply => {
  const scope = scopeOf(ctx);
  const rows: IntegritySessionRow[] = scopedSessions(ctx, scope)
    .filter((s) => isFlagged(ctx.store, s))
    .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))
    .map((s) => {
      const exam = examById(ctx.store, s.exam_id);
      const user = userById(ctx.store, s.user_id);
      const dept = deptOf(ctx.store, s);
      const alerts = ctx.store.alerts.filter((a) => a.session === s.id);
      return {
        session_id: s.id,
        exam_id: s.exam_id,
        exam_title: exam?.title ?? "",
        department_abbreviation: dept?.abbreviation ?? null,
        user_id: s.user_id,
        username: user?.username ?? "",
        full_name: user ? fullName(user) : "",
        seat_label: s.seat_label,
        status: s.status,
        terminated: s.status === "terminated",
        started_at: s.started_at,
        submitted_at: s.submitted_at,
        percentage_score: s.percentage_score,
        ebi_average: s.ebi_average,
        alert_count: alerts.length,
        unresolved_alerts: alerts.filter((a) => !a.resolved).length,
        alerts: alerts.map((a) => ({
          id: a.id,
          alert_type: a.alert_type,
          severity: a.severity,
          message: a.message,
          metric_pct: a.metric_pct,
          resolved: a.resolved,
          created_at: a.created_at,
        })),
      };
    });
  const body: IntegritySessionsResponse = {
    count: rows.length,
    truncated: rows.length > 500,
    results: rows.slice(0, 500),
  };
  return ok(body);
};

function metrics(store: DemoStore, sessions: DemoSession[]): OutcomeMetrics {
  const completed = sessions.filter((s) => s.status === "completed");
  const flagged = sessions.filter((s) => isFlagged(store, s));
  const ebi = sessions.filter((s) => s.ebi_average !== null).map((s) => s.ebi_average as number);
  const scored = completed
    .filter((s) => s.percentage_score !== null)
    .map((s) => s.percentage_score as number);
  return {
    sessions: sessions.length,
    completed_sessions: completed.length,
    examinees: new Set(sessions.map((s) => s.user_id)).size,
    pass_rate: rate(completed.filter((s) => s.passed).length, completed.length),
    average_score: scored.length ? round1(avg(scored) as number) : null,
    average_ebi: ebi.length ? round2(avg(ebi) as number) : null,
    flagged_sessions: flagged.length,
    flagged_candidates: new Set(flagged.map((s) => s.user_id)).size,
    flagged_rate: rate(flagged.length, sessions.length),
  };
}

const FINISHED = ["completed", "pending_review", "terminated"];

function finishedSessions(ctx: Ctx): DemoSession[] {
  return visibleSessions(ctx).filter((s) => FINISHED.includes(s.status) && s.submitted_at);
}

const schoolYears = (ctx: Ctx): DemoReply => {
  const dept = ctx.req.query.get("department") ? toInt(ctx.req.query.get("department")) : null;
  const sessions = finishedSessions(ctx).filter((s) => !dept || deptOf(ctx.store, s)?.id === dept);
  const years = new Map<number, DemoSession[]>();
  for (const s of sessions) {
    const year = schoolYearOf(Date.parse(s.submitted_at as string));
    years.set(year, [...(years.get(year) ?? []), s]);
  }
  const body: SchoolYearReport = {
    start_month: SCHOOL_YEAR_START_MONTH,
    years: [...years.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([start, list]) => ({
        school_year: schoolYearLabel(start),
        start_year: start,
        period_start: schoolYearPeriod(start).first,
        period_end: schoolYearPeriod(start).last,
        exams: new Set(list.map((s) => s.exam_id)).size,
        ...metrics(ctx.store, list),
      }))
      .filter((row) => row.completed_sessions > 0),
  };
  return ok(body);
};

const schoolYearDetail = (ctx: Ctx): DemoReply => {
  const start = Number(ctx.params[0]);
  const sessions = finishedSessions(ctx).filter(
    (s) => schoolYearOf(Date.parse(s.submitted_at as string)) === start,
  );
  const byExam = [...new Set(sessions.map((s) => s.exam_id))]
    .map((examId) => {
      const exam = examById(ctx.store, examId);
      const dept = ctx.store.departments.find((d) => d.id === exam?.department_ids[0]);
      return {
        exam_id: examId,
        exam_title: exam?.title ?? "",
        department_abbreviation: dept?.abbreviation ?? null,
        ...metrics(
          ctx.store,
          sessions.filter((s) => s.exam_id === examId),
        ),
      };
    })
    .filter((r) => r.completed_sessions > 0)
    .sort((a, b) => a.exam_title.localeCompare(b.exam_title));
  const byDepartment = ctx.store.departments
    .map((d) => ({
      department_id: d.id as number | null,
      department_name: d.name,
      department_abbreviation: d.abbreviation,
      ...metrics(
        ctx.store,
        sessions.filter((s) => deptOf(ctx.store, s)?.id === d.id),
      ),
    }))
    .filter((r) => r.completed_sessions > 0);
  const body: SchoolYearDetail = {
    school_year: schoolYearLabel(start),
    start_year: start,
    by_exam: byExam,
    by_department: byDepartment,
  };
  return ok(body);
};

// --- exports ----------------------------------------------------------------------------

const csvCell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const exportSessionsCsv = (ctx: Ctx): DemoReply => {
  requirePermission(ctx, "reports.export");
  const header = [
    "Examinee",
    "Username",
    "Exam",
    "Department",
    "Status",
    "Started",
    "Submitted",
    "Score %",
    "Passed",
    "Alerts",
    "EBI",
  ];
  const rows = sessionReportRows(ctx.store, ctx.now).map((r) => [
    r.user_full_name,
    r.user,
    r.exam_title,
    r.department_abbreviation,
    r.status,
    r.started_at,
    r.submitted_at,
    r.percentage_score,
    r.passed,
    r.alert_count,
    r.ebi_average,
  ]);
  const text = [header, ...rows].map((line) => line.map(csvCell).join(",")).join("\n");
  return {
    status: 200,
    binary: { data: text, type: "text/csv", filename: "knowing-eye-sessions.csv" },
  };
};

const exportIntegrityCsv = (ctx: Ctx): DemoReply => {
  requirePermission(ctx, "reports.export");
  const reply = integritySessions(ctx);
  const body = reply.body as IntegritySessionsResponse;
  const header = ["Examinee", "Exam", "Status", "Alerts", "Unresolved", "EBI", "Seat"];
  const rows = body.results.map((r) => [
    r.full_name,
    r.exam_title,
    r.status,
    r.alert_count,
    r.unresolved_alerts,
    r.ebi_average,
    r.seat_label,
  ]);
  const text = [header, ...rows].map((line) => line.map(csvCell).join(",")).join("\n");
  return {
    status: 200,
    binary: { data: text, type: "text/csv", filename: "knowing-eye-integrity.csv" },
  };
};

const pdfReply = (title: string, lines: string[], filename: string): DemoReply => ({
  status: 200,
  binary: { data: makePdf(title, lines), type: "application/pdf", filename },
});

const exportSessionsPdf = (ctx: Ctx): DemoReply => {
  requirePermission(ctx, "reports.export");
  const rows = sessionReportRows(ctx.store, ctx.now);
  return pdfReply(
    "Knowing Eye - exam sessions (demo)",
    [
      `${rows.length} sessions in the demo data set.`,
      "This PDF is generated in the browser from sample data.",
      `Generated ${isoAt(ctx.now)}`,
    ],
    "knowing-eye-sessions.pdf",
  );
};

const exportIntegrityPdf = (ctx: Ctx): DemoReply => {
  requirePermission(ctx, "reports.export");
  const body = integritySessions(ctx).body as IntegritySessionsResponse;
  return pdfReply(
    "Knowing Eye - exam integrity (demo)",
    [
      `${body.count} flagged sessions in the selected scope.`,
      "This PDF is generated in the browser from sample data.",
      `Generated ${isoAt(ctx.now)}`,
    ],
    "knowing-eye-integrity.pdf",
  );
};

const sessionPdf = (ctx: Ctx): DemoReply => {
  const session = sessionById(ctx.store, String(ctx.params[0]));
  if (!session || (!isStaff(ctx.user) && session.user_id !== ctx.user.id))
    notFound("Session not found.");
  const found = session as DemoSession;
  const exam = examById(ctx.store, found.exam_id);
  const user = userById(ctx.store, found.user_id);
  if (!exam || !user) fail(404, "Session not found.");
  return pdfReply(
    `Exam report - ${exam?.title ?? ""}`,
    [
      `Examinee: ${user ? fullName(user) : ""}`,
      `Status: ${found.status}`,
      `Score: ${found.percentage_score ?? "n/a"}%`,
      "This PDF is generated in the browser from sample data.",
    ],
    `exam-report-${found.id.slice(0, 8)}.pdf`,
  );
};

export const reportRoutes: Route[] = [
  route("GET", "/reports/summary/", summary),
  route("GET", "/reports/timeseries/", timeseries),
  route("GET", "/reports/sessions/", listSessionReports),
  route("GET", "/reports/sessions/{s}/", sessionReport),
  route("GET", "/reports/sessions/{s}/pdf/", sessionPdf),
  route("GET", "/reports/export/csv/", exportSessionsCsv),
  route("GET", "/reports/export/pdf/", exportSessionsPdf),
  route("GET", "/reports/integrity/", integrity),
  route("GET", "/reports/integrity/sessions/", integritySessions),
  route("GET", "/reports/integrity/export/csv/", exportIntegrityCsv),
  route("GET", "/reports/integrity/export/pdf/", exportIntegrityPdf),
  route("GET", "/reports/school-years/", schoolYears),
  route("GET", "/reports/school-years/{n}/", schoolYearDetail),
];
