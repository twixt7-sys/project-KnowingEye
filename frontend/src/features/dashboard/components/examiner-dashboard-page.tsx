import { Activity, AlertTriangle, BarChart3, Eye, Plus, TrendingUp, Users } from "@/shared/icons";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { formatApiError } from "@/core/config/api";
import { brand } from "@/core/config/brand";
import { useAuth } from "@/core/providers/auth-provider";
import { ExamCatalog } from "@/features/dashboard/components/exam-catalog";
import { dashboardQueries, EXAMINER_DASHBOARD_POLL_MS } from "@/features/dashboard/queries/queries";
import { createExam } from "@/features/exams/api/exam-api";
import {
  CheckboxSetting,
  DepartmentChecklist,
} from "@/features/exams/components/builder/builder-primitives";
import {
  type ExamForm,
  toDatetimeLocal,
  toIsoOrNull,
} from "@/features/exams/schemas/builder-schemas";
import { IconAction } from "@/shared/components/common/icon-action";
import { PageShell } from "@/shared/components/layout/page-shell";
import { SectionPanel } from "@/shared/components/layout/section-panel";
import { StatCard } from "@/shared/components/layout/stat-card";
import { EmptyState } from "@/shared/components/patterns/empty-state";
import { IrisGauge } from "@/shared/components/patterns/iris-gauge";
import { LoadingState } from "@/shared/components/patterns/loading-state";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/components/ui/tooltip";
import type { AppIcon } from "@/shared/icons";
import { type AccentKey, accentStyle } from "@/shared/lib/accent-style";
import { cardEnterAt, pageEnter, useMotionSafe } from "@/shared/lib/motion";

/** Same settings as the exam builder's "Exam settings" tab, plus the locked-in home department. */
interface CreateExamForm
  extends Pick<
    ExamForm,
    | "title"
    | "description"
    | "instructions"
    | "duration_minutes"
    | "passing_score"
    | "max_attempts"
    | "monitoring_enabled"
    | "shuffle_questions"
    | "shuffle_options"
    | "disable_copy_paste"
    | "requires_assignment"
    | "is_practice"
    | "presentation_mode"
    | "available_from"
    | "available_until"
    | "results_release_at"
    | "department_ids"
  > {
  department_id: number | "";
  category_id: number | "";
}

const EMPTY_FORM: CreateExamForm = {
  title: "",
  description: "",
  duration_minutes: 120,
  passing_score: 50,
  instructions: "",
  department_id: "",
  department_ids: [],
  category_id: "",
  max_attempts: 1,
  monitoring_enabled: true,
  shuffle_questions: false,
  shuffle_options: false,
  disable_copy_paste: false,
  requires_assignment: false,
  is_practice: false,
  presentation_mode: "one_per_page",
  available_from: "",
  available_until: "",
  results_release_at: "",
};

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

/**
 * Theria-style round action chip: a module-accent circle with a soft shadow
 * that grows on hover and presses down on tap.
 */
function QuickChip({
  to,
  label,
  icon: Icon,
  accent,
}: {
  to: string;
  label: string;
  icon: AppIcon;
  accent: AccentKey;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to={to}
          aria-label={label}
          style={accentStyle(accent)}
          className="module-accent-solid flex h-10 w-10 items-center justify-center rounded-full shadow-md ring-1 ring-black/5 transition-transform duration-200 hover:scale-105 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Icon className="h-[18px] w-[18px]" weight="duotone" aria-hidden />
        </Link>
      </TooltipTrigger>
      <TooltipContent sideOffset={6}>{label}</TooltipContent>
    </Tooltip>
  );
}

export function ExaminerDashboardPage() {
  const navigate = useNavigate();
  const { safe } = useMotionSafe();
  const { user } = useAuth();
  // Three independent queries: the exam list renders as soon as it arrives instead of
  // waiting on the (slower) KPI aggregation.
  const summaryQuery = useQuery(dashboardQueries.examinerSummary());
  const examsQuery = useQuery({
    ...dashboardQueries.examinerExams(),
    refetchInterval: EXAMINER_DASHBOARD_POLL_MS,
  });
  const sessionsQuery = useQuery(dashboardQueries.examinerSessions());
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<CreateExamForm>(EMPTY_FORM);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createBusy, setCreateBusy] = useState(false);

  const departmentsQuery = useQuery({
    ...dashboardQueries.departments(true),
    enabled: showCreate,
  });
  const categoriesQuery = useQuery(dashboardQueries.categories(true));

  const summary = summaryQuery.data ?? null;
  const exams = examsQuery.data ?? [];
  const activeSessions = sessionsQuery.data ?? [];
  const departments = departmentsQuery.data ?? [];
  const departmentsLoading = departmentsQuery.isLoading;
  const categories = categoriesQuery.data ?? [];

  // `isLoading` is true only for the first fetch with nothing cached, so the
  // lists show a spinner until the server has actually answered - and "no exams"
  // is only ever claimed after that.
  const examsLoading = examsQuery.isLoading;
  const sessionsLoading = sessionsQuery.isLoading;
  const loadError =
    examsQuery.error != null ? formatApiError(examsQuery.error, "Could not load exams") : null;
  const sessionsError = sessionsQuery.error != null;
  // KPI cards otherwise sit on "-", indistinguishable from still loading.
  const summaryFailed = summaryQuery.error != null && !summary;

  const selectedDepartment = departments.find((d) => d.id === form.department_id);
  const codePreview = selectedDepartment
    ? `${selectedDepartment.abbreviation}-${new Date().getFullYear()}-A`
    : null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.department_id) {
      setCreateError("Select a department.");
      return;
    }
    if (form.available_from && new Date(form.available_from) < new Date()) {
      setCreateError("The opening date can't be in the past.");
      return;
    }
    if (
      form.available_from &&
      form.available_until &&
      new Date(form.available_until) <= new Date(form.available_from)
    ) {
      setCreateError("The closing date must be after the opening date.");
      return;
    }
    setCreateError(null);
    setCreateBusy(true);
    try {
      const created = await createExam({
        title: form.title,
        description: form.description,
        instructions: form.instructions,
        department_id: form.department_id,
        // The home department is always part of the visible-to set.
        department_ids: Array.from(new Set([form.department_id, ...form.department_ids])),
        category_id: form.category_id || null,
        duration_minutes: form.duration_minutes,
        passing_score: form.passing_score,
        max_attempts: form.max_attempts,
        monitoring_enabled: form.monitoring_enabled,
        shuffle_questions: form.shuffle_questions,
        shuffle_options: form.shuffle_options,
        disable_copy_paste: form.disable_copy_paste,
        requires_assignment: form.requires_assignment,
        is_practice: form.is_practice,
        presentation_mode: form.presentation_mode,
        available_from: toIsoOrNull(form.available_from),
        available_until: toIsoOrNull(form.available_until),
        results_release_at: toIsoOrNull(form.results_release_at),
      });
      setForm(EMPTY_FORM);
      setShowCreate(false);
      navigate(`/examiner/exams/${created.id}/edit`);
    } catch (err) {
      setCreateError(formatApiError(err));
    } finally {
      setCreateBusy(false);
    }
  };

  return (
    <PageShell fill accent="home">
      {/* Hero greeting card: warm welcome, date eyebrow and quick actions */}
      <motion.section
        {...safe(pageEnter)}
        className="relative mb-5 shrink-0 overflow-hidden rounded-3xl bg-card px-5 py-5 shadow-sm ring-1 ring-border/50 sm:px-6 sm:py-6"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -left-12 -top-12 h-44 w-44 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--primary)_14%,transparent),transparent)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-16 -right-12 h-40 w-40 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--secondary)_14%,transparent),transparent)]"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <p className="kicker">{brand.departmentName}</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-[1.75rem]">
              {timeOfDayGreeting()}, {user?.username ?? "Examiner"}
            </h1>
            <p className="mt-1.5 flex items-center gap-2 text-sm text-muted-foreground">
              {summary && summary.active_sessions > 0 ? (
                <>
                  <span className="live-dot" aria-hidden />
                  {summary.active_sessions} examinee
                  {summary.active_sessions === 1 ? " is" : "s are"} taking an exam right now.
                </>
              ) : (
                "All quiet — no exams in progress."
              )}
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 sm:items-end">
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground">
              {todayStamp}
            </p>
            <div className="flex items-center gap-2">
              <div className="mr-1 flex items-center gap-2">
                <QuickChip
                  to="/monitoring"
                  label="Live monitoring"
                  icon={Eye}
                  accent="monitoring"
                />
                <QuickChip
                  to="/reports"
                  label="Reports & analytics"
                  icon={BarChart3}
                  accent="reports"
                />
                <QuickChip to="/users" label="Manage users" icon={Users} accent="users" />
              </div>
              <Button onClick={() => setShowCreate(true)}>
                <Plus className="h-4 w-4" />
                Create exam
              </Button>
            </div>
          </div>
        </div>
      </motion.section>

      <div className="page-metrics mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          <StatCard
            key="active"
            className="h-full"
            accent="monitoring"
            label="Active sessions"
            value={summary ? String(summary.active_sessions) : "-"}
            hint={
              summary
                ? `${summary.total_sessions} total`
                : summaryFailed
                  ? "Unavailable"
                  : undefined
            }
            icon={Activity}
          />,
          <StatCard
            key="events"
            className="h-full"
            accent="exams"
            label="Behavior events"
            value={summary ? String(summary.behavior_events) : "-"}
            hint={summaryFailed ? "Unavailable" : "CV pipeline"}
            icon={BarChart3}
          />,
          <StatCard
            key="alerts"
            className="h-full"
            label="Unresolved alerts"
            value={summary ? String(summary.unresolved_alerts) : "-"}
            hint={summaryFailed ? "Unavailable" : "Needs review"}
            icon={AlertTriangle}
            tone="warning"
          />,
          <StatCard
            key="score"
            className="h-full"
            label="Average score"
            value={summary?.average_score != null ? `${summary.average_score.toFixed(1)}%` : "-"}
            hint={
              summary?.pass_rate != null
                ? `Pass rate ${summary.pass_rate.toFixed(0)}%`
                : summaryFailed
                  ? "Unavailable"
                  : undefined
            }
            icon={TrendingUp}
            tone="success"
          />,
        ].map((card, i) => (
          <motion.div key={card.key} {...safe(cardEnterAt(i))} className="min-w-0">
            {card}
          </motion.div>
        ))}
      </div>

      <div className="page-body page-body-grid page-body-grid--2-1 min-h-0 max-xl:grid-cols-[minmax(0,1fr)]">
        <ExamCatalog
          view="active"
          exams={exams}
          loading={examsLoading}
          error={loadError}
          onRetry={() => void examsQuery.refetch()}
          onCreate={() => setShowCreate(true)}
        />

        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <SectionPanel title="Performance" description="Across all completed sessions.">
            <div className="flex items-center justify-center gap-6 px-4 py-5">
              <IrisGauge value={summary?.average_score ?? 0} label="Avg. score" tone="default" />
              <IrisGauge
                value={summary?.pass_rate ?? 0}
                label="Pass rate"
                tone={summary?.pass_rate != null && summary.pass_rate >= 60 ? "success" : "warning"}
              />
            </div>
          </SectionPanel>

          <SectionPanel
            fill
            title="Live sessions"
            description="Examinees currently in progress."
            actionHref="/monitoring"
            actionLabel="Open monitoring"
          >
            {sessionsLoading ? (
              <LoadingState label="Loading sessions…" />
            ) : sessionsError && activeSessions.length === 0 ? (
              <EmptyState
                icon={AlertTriangle}
                title="Couldn't load sessions"
                description="Live sessions will appear here once the dashboard reloads."
              />
            ) : activeSessions.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No live sessions"
                description="When an examinee starts a monitored exam, their session appears here."
              />
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
                {activeSessions.map((s) => {
                  const name = s.user_full_name || s.user;
                  return (
                    <div
                      key={s.id}
                      className="flex items-center gap-3 rounded-xl bg-card px-3 py-2.5 shadow-sm ring-1 ring-border/50 transition-shadow hover:shadow-md"
                    >
                      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/15 text-sm font-bold text-secondary">
                        {(name?.[0] ?? "?").toUpperCase()}
                        <span className="live-dot absolute -right-1 -top-1 !h-2 !w-2" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{name}</p>
                        <p className="truncate text-xs text-muted-foreground">{s.exam_title}</p>
                      </div>
                      <span
                        className="shrink-0 rounded-full bg-muted px-2 py-0.5 font-mono text-[0.65rem] tabular-nums text-muted-foreground"
                        title="Behavior events"
                      >
                        {s.behavior_event_count} ev
                      </span>
                      <IconAction
                        label="Inspect session"
                        icon={Eye}
                        tone="primary"
                        to={`/monitoring/${s.id}`}
                        className="rounded-full"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </SectionPanel>
        </div>
      </div>

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader className="text-left">
            <p className="kicker">New examination</p>
            <DialogTitle className="text-2xl font-bold tracking-tight">Create new exam</DialogTitle>
            <DialogDescription className="sr-only">
              Set up the exam, then add questions in the builder.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm">Title</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Legacy College Entrance Exam 2026"
                className="form-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm">Department</label>
              <select
                required
                value={form.department_id}
                onChange={(e) =>
                  setForm({
                    ...form,
                    department_id: e.target.value ? Number(e.target.value) : "",
                  })
                }
                className="form-field"
                disabled={departmentsLoading}
              >
                <option value="">
                  {departmentsLoading ? "Loading departments…" : "Select a department"}
                </option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name} ({dept.abbreviation})
                  </option>
                ))}
              </select>
              {departments.length === 0 && !departmentsLoading && (
                <p className="mt-1 text-xs text-muted-foreground">
                  No active departments.{" "}
                  <Link to="/settings" className="text-primary underline">
                    Add one in Settings
                  </Link>
                  .
                </p>
              )}
              {codePreview && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Exam code will be generated automatically (e.g. {codePreview}).
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-sm">Category (optional)</label>
              <select
                value={form.category_id}
                onChange={(e) =>
                  setForm({
                    ...form,
                    category_id: e.target.value ? Number(e.target.value) : "",
                  })
                }
                className="form-field"
              >
                <option value="">No category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="mb-1 block text-sm">
                Also visible to (shared/general-ed departments)
              </span>
              <DepartmentChecklist
                departments={departments}
                value={form.department_ids}
                onChange={(department_ids) => setForm({ ...form, department_ids })}
                lockedId={form.department_id || null}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                The home department above is always included. Add more for shared or
                general-education exams discoverable from other departments too.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-sm">Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="form-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm">Instructions</label>
              <textarea
                rows={3}
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                className="form-field"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-sm">Duration (minutes)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.duration_minutes}
                  onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })}
                  className="form-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm">Passing score (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={form.passing_score}
                  onChange={(e) => setForm({ ...form, passing_score: Number(e.target.value) })}
                  className="form-field"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm">Max attempts per examinee</label>
              <input
                type="number"
                min={1}
                value={form.max_attempts}
                onChange={(e) => setForm({ ...form, max_attempts: Number(e.target.value) })}
                className="form-field"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-sm">Opens at (optional)</label>
                <input
                  type="datetime-local"
                  value={form.available_from}
                  onChange={(e) => setForm({ ...form, available_from: e.target.value })}
                  min={toDatetimeLocal(new Date().toISOString())}
                  className="form-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm">Closes at (optional)</label>
                <input
                  type="datetime-local"
                  value={form.available_until}
                  onChange={(e) => setForm({ ...form, available_until: e.target.value })}
                  min={form.available_from || undefined}
                  className="form-field"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-sm">Presentation mode</label>
                <select
                  value={form.presentation_mode}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      presentation_mode: e.target.value as CreateExamForm["presentation_mode"],
                    })
                  }
                  className="form-field"
                >
                  <option value="one_per_page">One question per page</option>
                  <option value="section_per_page">One section per page</option>
                  <option value="scroll_all">All questions (scroll)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm">Results release at (optional)</label>
                <input
                  type="datetime-local"
                  value={form.results_release_at}
                  onChange={(e) => setForm({ ...form, results_release_at: e.target.value })}
                  className="form-field"
                />
              </div>
            </div>

            <div className="space-y-3">
              <CheckboxSetting
                checked={form.monitoring_enabled}
                onCheckedChange={(monitoring_enabled) => setForm({ ...form, monitoring_enabled })}
                title="Camera monitoring"
                description="When enabled, examinees complete proctoring setup and their webcam stays active during the exam. Disable for practice quizzes or environments where monitoring is not required."
              />
              <CheckboxSetting
                checked={form.shuffle_questions}
                onCheckedChange={(shuffle_questions) => setForm({ ...form, shuffle_questions })}
                title="Shuffle questions"
                description="Present questions in a random order for each examinee. The order stays fixed for the duration of their attempt."
              />
              <CheckboxSetting
                checked={form.shuffle_options}
                onCheckedChange={(shuffle_options) => setForm({ ...form, shuffle_options })}
                title="Shuffle answer options"
                description="Randomize multiple-choice option order per attempt."
              />
              <CheckboxSetting
                checked={form.disable_copy_paste}
                onCheckedChange={(disable_copy_paste) => setForm({ ...form, disable_copy_paste })}
                title="Disable copy and paste"
                description="Block copy, cut, and paste while examinees take the exam, including inside answer fields, so answers must be typed."
              />
              <CheckboxSetting
                checked={form.requires_assignment}
                onCheckedChange={(requires_assignment) => setForm({ ...form, requires_assignment })}
                title="Assigned candidates only"
                description="Only rostered examinees can see and start this exam."
              />
              <CheckboxSetting
                checked={form.is_practice}
                onCheckedChange={(is_practice) => setForm({ ...form, is_practice })}
                title="Practice exam"
                description="Unlimited attempts; use for dry runs before the real admission exam."
              />
            </div>

            {createError && <p className="text-sm text-destructive">{createError}</p>}

            <div className="flex gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setShowCreate(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createBusy} className="flex-1">
                {createBusy ? "Creating…" : "Create & add questions"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
