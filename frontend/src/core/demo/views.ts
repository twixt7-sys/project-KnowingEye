/**
 * Shapes the API returns, built from the store. Field names follow the
 * backend serializers (features/{exams,session,reports}/*) and the TypeScript
 * types in shared/types/api.ts.
 */
import type {
  AlertRow,
  BehaviorLogRow,
  Department,
  ExamSession,
  Question,
  SessionDepartmentAnalytics,
  SessionExamBehaviorIndex,
  SessionReportRow,
} from "@/shared/types/api";
import { currentEbi } from "./live";
import {
  EDIT_LOCK_MESSAGES,
  canUnpublish,
  editLock,
  examQuestions,
  isOpenForTaking,
  isoAt,
  presentedQuestions,
  readiness,
  remainingSeconds,
  scheduleState,
} from "./logic";
import { Rng, round1, round2 } from "./prng";
import type { BehaviorEventType, DemoExam, DemoSession, DemoStore, DemoUser } from "./store";

export const fullName = (u: Pick<DemoUser, "first_name" | "last_name" | "username">): string =>
  `${u.first_name} ${u.last_name}`.trim() || u.username;

export function userById(store: DemoStore, id: number): DemoUser | undefined {
  return store.users.find((u) => u.id === id);
}

export function examById(store: DemoStore, id: number): DemoExam | undefined {
  return store.exams.find((e) => e.id === id);
}

export function sessionById(store: DemoStore, id: string): DemoSession | undefined {
  return store.sessions.find((s) => s.id === id);
}

function deptSummary(
  store: DemoStore,
  id: number,
): Pick<Department, "id" | "name" | "abbreviation"> | null {
  const d = store.departments.find((x) => x.id === id);
  return d ? { id: d.id, name: d.name, abbreviation: d.abbreviation } : null;
}

function categorySummary(store: DemoStore, id: number | null) {
  const c = id === null ? undefined : store.categories.find((x) => x.id === id);
  return c ? { id: c.id, name: c.name, slug: c.slug } : null;
}

export function departmentsOf(store: DemoStore, exam: DemoExam) {
  return exam.department_ids
    .map((id) => deptSummary(store, id))
    .filter((d): d is NonNullable<typeof d> => d !== null);
}

export function attemptsUsed(store: DemoStore, examId: number, userId: number): number {
  return store.sessions.filter(
    (s) => s.exam_id === examId && s.user_id === userId && s.status !== "setup",
  ).length;
}

export function attemptsRemaining(store: DemoStore, exam: DemoExam, userId: number): number {
  const assignment = (store.assignments[exam.id] ?? []).find((a) => a.user === userId);
  const allowed = assignment?.attempts_override ?? exam.max_attempts;
  return Math.max(0, allowed - attemptsUsed(store, exam.id, userId));
}

export function examListRow(store: DemoStore, exam: DemoExam, now: number) {
  const depts = departmentsOf(store, exam);
  const creator = userById(store, exam.created_by);
  const count = (store.questions[exam.id] ?? []).length;
  return {
    id: exam.id,
    title: exam.title,
    description: exam.description,
    exam_code: exam.exam_code,
    department: depts[0] ?? null,
    departments: depts,
    department_ids: exam.department_ids,
    category: categorySummary(store, exam.category_id),
    category_id: exam.category_id,
    duration_minutes: exam.duration_minutes,
    total_questions: count,
    passing_score: exam.passing_score,
    status: exam.status,
    available_from: exam.available_from,
    available_until: exam.available_until,
    max_attempts: exam.max_attempts,
    monitoring_enabled: exam.monitoring_enabled,
    shuffle_questions: exam.shuffle_questions,
    shuffle_options: exam.shuffle_options,
    disable_copy_paste: exam.disable_copy_paste,
    unanswered_counts_as_wrong: exam.unanswered_counts_as_wrong,
    requires_assignment: exam.requires_assignment,
    exclude_completed_examinees: exam.exclude_completed_examinees,
    results_release_at: exam.results_release_at,
    show_correct_answers: exam.show_correct_answers,
    is_practice: exam.is_practice,
    presentation_mode: exam.presentation_mode,
    max_tab_switches: exam.max_tab_switches,
    is_open: isOpenForTaking(exam, now),
    schedule_state: scheduleState(exam, now),
    approval_status: exam.approval_status,
    submitted_at: exam.submitted_at,
    reviewed_at: exam.reviewed_at,
    rejection_note: exam.rejection_note,
    created_by: exam.created_by,
    created_by_name: creator ? fullName(creator) : "",
    created_at: exam.created_at,
    question_count: count,
  };
}

export function questionAdmin(question: Question): Question {
  return { ...question, attachments: question.attachments ?? [] };
}

export function questionTake(question: Question) {
  return {
    id: question.id,
    question_text: question.question_text,
    question_type: question.question_type,
    options: question.options,
    points: question.points,
    order: question.order,
    attachments: question.attachments ?? [],
    section: question.section ?? null,
  };
}

export function examDetail(store: DemoStore, exam: DemoExam, now: number) {
  const creator = userById(store, exam.created_by);
  const submitter = exam.submitted_by ? userById(store, exam.submitted_by) : undefined;
  const reviewer = exam.reviewed_by ? userById(store, exam.reviewed_by) : undefined;
  const lock = editLock(store, exam, now);
  return {
    ...examListRow(store, exam, now),
    instructions: exam.instructions,
    created_by_email: creator?.email ?? "",
    submitted_by: exam.submitted_by,
    submitted_by_name: submitter ? fullName(submitter) : "",
    reviewed_by: exam.reviewed_by,
    reviewed_by_name: reviewer ? fullName(reviewer) : "",
    approval_events: exam.approval_events.map((e) => ({
      ...e,
      actor_name:
        e.actor_name ||
        (e.actor
          ? fullName(
              userById(store, e.actor) ??
                ({ first_name: "", last_name: "", username: "" } as DemoUser),
            )
          : ""),
    })),
    questions: examQuestions(store, exam.id).map(questionAdmin),
    sections: [...(store.sections[exam.id] ?? [])].sort((a, b) => a.order - b.order),
    publish_readiness: readiness(store, exam),
    questions_editable: lock === null && !hasLive(store, exam.id),
    edit_lock: lock,
    edit_lock_message: lock ? EDIT_LOCK_MESSAGES[lock] : null,
    can_unpublish: canUnpublish(store, exam, now),
    updated_at: exam.updated_at,
  };
}

function hasLive(store: DemoStore, examId: number): boolean {
  return store.sessions.some(
    (s) => s.exam_id === examId && (s.status === "in_progress" || s.status === "paused"),
  );
}

/** The exam as an examinee receives it: no answer keys. */
export function examTake(store: DemoStore, exam: DemoExam, now: number, questions?: Question[]) {
  const row = examListRow(store, exam, now);
  const creator = userById(store, exam.created_by);
  return {
    ...row,
    instructions: exam.instructions,
    created_by_name: creator ? fullName(creator) : "",
    sections: [...(store.sections[exam.id] ?? [])].sort((a, b) => a.order - b.order),
    questions: (questions ?? examQuestions(store, exam.id)).map(questionTake),
  };
}

export function examMine(store: DemoStore, exam: DemoExam, now: number, userId: number) {
  const assignment = (store.assignments[exam.id] ?? []).find((a) => a.user === userId);
  return {
    ...examListRow(store, exam, now),
    attempts_remaining: attemptsRemaining(store, exam, userId),
    extra_time_minutes: assignment?.extra_time_minutes ?? 0,
  };
}

// --- sessions ----------------------------------------------------------------

export function resultsVisible(exam: DemoExam, session: DemoSession, now: number): boolean {
  if (!["completed", "pending_review", "terminated", "expired"].includes(session.status))
    return false;
  if (exam.show_correct_answers === "never") return false;
  if (exam.show_correct_answers === "immediately") return true;
  return !exam.results_release_at || now >= Date.parse(exam.results_release_at);
}

export function isGraderRole(user: DemoUser): boolean {
  return user.role !== "STUDENT";
}

function alertIndex(store: DemoStore): Map<string, AlertRow[]> {
  const map = new Map<string, AlertRow[]>();
  for (const alert of store.alerts) {
    const list = map.get(alert.session);
    if (list) list.push(alert);
    else map.set(alert.session, [alert]);
  }
  return map;
}

export function eventTotal(session: DemoSession): number {
  return Object.values(session.events).reduce((sum, n) => sum + (n ?? 0), 0);
}

export function sessionResponses(
  store: DemoStore,
  session: DemoSession,
  exam: DemoExam,
  viewer: DemoUser,
  now: number,
) {
  const grader = isGraderRole(viewer);
  const showKey = grader || resultsVisible(exam, session, now);
  const finished = !["setup", "in_progress", "paused"].includes(session.status);
  const questions = new Map((store.questions[exam.id] ?? []).map((q) => [q.id, q]));
  return session.responses.map((r) => {
    const q = questions.get(r.question);
    return {
      id: r.id,
      question: r.question,
      question_text: q?.question_text ?? "",
      question_type: q?.question_type ?? "multiple_choice",
      answer_text: r.answer_text,
      is_correct: grader || finished ? r.is_correct : undefined,
      time_spent: r.time_spent,
      points: q?.points ?? 0,
      points_awarded: r.points_awarded,
      grader_comment: r.grader_comment,
      flagged_for_review: r.flagged_for_review,
      correct_answer: showKey ? q?.correct_answer : undefined,
    };
  });
}

/** Full session payload (the examinee's attempt, or the inspector's copy). */
export function sessionPayload(
  store: DemoStore,
  session: DemoSession,
  viewer: DemoUser,
  now: number,
): ExamSession & Record<string, unknown> {
  const exam = examById(store, session.exam_id) as DemoExam;
  const owner = userById(store, session.user_id);
  const remaining = remainingSeconds(exam, session, now);
  const hideScore = session.status === "pending_review" && !isGraderRole(viewer);
  const take = isGraderRole(viewer)
    ? {
        ...examTake(store, exam, now, presentedQuestions(store, session)),
        questions: presentedQuestions(store, session).map(questionAdmin),
      }
    : examTake(store, exam, now, presentedQuestions(store, session));
  return {
    id: session.id,
    user: session.user_id,
    user_name: owner ? fullName(owner) : "",
    user_email: owner?.email ?? "",
    exam: take as unknown as ExamSession["exam"],
    exam_title: exam.title,
    exam_duration_minutes: exam.duration_minutes,
    status: session.status,
    started_at: session.started_at,
    exam_started_at: session.exam_started_at,
    submitted_at: session.submitted_at ?? undefined,
    deadline_at: session.status === "in_progress" ? isoAt(now + remaining * 1000) : null,
    time_remaining: remaining,
    time_remaining_seconds: remaining,
    total_score: hideScore ? undefined : (session.total_score ?? undefined),
    percentage_score: hideScore ? undefined : (session.percentage_score ?? undefined),
    passed: hideScore ? undefined : (session.passed ?? undefined),
    option_order: session.option_order,
    accommodation_extra_minutes: session.accommodation_extra_minutes,
    paused_at: session.paused_at,
    pause_reason: session.pause_reason,
    seat_label: session.seat_label,
    responses: sessionResponses(store, session, exam, viewer, now),
  };
}

export function sessionListRow(
  store: DemoStore,
  session: DemoSession,
  viewer: DemoUser,
  now: number,
) {
  const exam = examById(store, session.exam_id) as DemoExam;
  const owner = userById(store, session.user_id);
  const remaining = remainingSeconds(exam, session, now);
  const hideScore = session.status === "pending_review" && !isGraderRole(viewer);
  return {
    id: session.id,
    exam: examListRow(store, exam, now),
    exam_title: exam.title,
    user: session.user_id,
    user_name: owner ? fullName(owner) : "",
    started_at: session.started_at,
    submitted_at: session.submitted_at ?? undefined,
    status: session.status,
    time_remaining_seconds: remaining,
    pause_reason: session.pause_reason,
    total_score: hideScore ? null : session.total_score,
    percentage_score: hideScore ? null : session.percentage_score,
    passed: hideScore ? null : session.passed,
  };
}

export function sessionReportRows(store: DemoStore, now: number): SessionReportRow[] {
  const index = alertIndex(store);
  const rows: SessionReportRow[] = [];
  for (const s of store.sessions) {
    if (s.status === "setup") continue;
    const exam = examById(store, s.exam_id);
    const user = userById(store, s.user_id);
    if (!exam || !user) continue;
    const alerts = index.get(s.id) ?? [];
    const dept = deptSummary(store, exam.department_ids[0] ?? -1);
    const ebi = currentEbi(s, now);
    rows.push({
      id: s.id,
      exam_id: exam.id,
      exam_title: exam.title,
      department_id: dept?.id ?? null,
      department_name: dept?.name ?? null,
      department_abbreviation: dept?.abbreviation ?? null,
      user: user.username,
      user_full_name: fullName(user),
      seat_label: s.seat_label,
      status: s.status,
      started_at: s.started_at,
      submitted_at: s.submitted_at,
      percentage_score: s.status === "pending_review" ? null : s.percentage_score,
      passed: s.status === "pending_review" ? null : s.passed,
      alert_count: alerts.length,
      unresolved_alert_count: alerts.filter((a) => !a.resolved).length,
      behavior_event_count: eventTotal(s),
      ebi_average: ebi,
      ebi_sample_count: ebi === null ? 0 : s.ebi_sample_count,
    });
  }
  return rows;
}

export function sessionReportRow(
  store: DemoStore,
  session: DemoSession,
  now: number,
): SessionReportRow | undefined {
  return sessionReportRows(store, now).find((r) => r.id === session.id);
}

// --- behaviour detail -----------------------------------------------------------

export function behaviorLogsFor(store: DemoStore, session: DemoSession): BehaviorLogRow[] {
  const rng = new Rng(`logs-${session.id}`);
  const started = Date.parse(session.started_at);
  const end = session.submitted_at ? Date.parse(session.submitted_at) : started + 30 * 60_000;
  const owner = userById(store, session.user_id);
  const logs: BehaviorLogRow[] = [];
  for (const [type, count] of Object.entries(session.events) as [BehaviorEventType, number][]) {
    for (let i = 0; i < Math.min(count, 12); i += 1) {
      logs.push({
        id: `${session.id.slice(0, 8)}-${type}-${i}`,
        session: session.id,
        session_user: owner?.username,
        event_type: type,
        score: round2(rng.float(0.2, 0.7)),
        confidence: round2(rng.float(0.6, 0.95)),
        metadata: {},
        timestamp: isoAt(started + Math.round(rng.float(0.1, 0.95) * (end - started))),
      });
    }
  }
  return logs.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0, 40);
}

export function behaviorSummaryFor(session: DemoSession) {
  const rng = new Rng(`summary-${session.id}`);
  return (Object.entries(session.events) as [BehaviorEventType, number][])
    .filter(([, count]) => count > 0)
    .map(([event_type, count]) => ({ event_type, count, avg_score: round2(rng.float(0.25, 0.65)) }))
    .sort((a, b) => b.count - a.count);
}

export function ebiBlock(session: DemoSession): SessionExamBehaviorIndex {
  const avg = session.ebi_average;
  if (avg === null) {
    return {
      average: null,
      sample_count: 0,
      indicator_count: 4,
      components: {
        face_presence: null,
        face_identity: null,
        upper_body_presence: null,
        looking_away_compliance: null,
      },
      identity_sample_count: 0,
      formula:
        "Mean of face presence, identity match, upper-body presence and looking-away compliance.",
    };
  }
  const rng = new Rng(`ebi-${session.id}`);
  const spread = (offset: number) =>
    round1(Math.min(100, Math.max(30, avg + offset + rng.float(-2, 2))));
  return {
    average: avg,
    sample_count: session.ebi_sample_count,
    indicator_count: 4,
    components: {
      face_presence: spread(4),
      face_identity: spread(2),
      upper_body_presence: spread(-1),
      looking_away_compliance: spread(-5),
    },
    identity_sample_count: session.ebi_sample_count,
    formula:
      "Mean of face presence, identity match, upper-body presence and looking-away compliance.",
  };
}

export function departmentAnalytics(
  store: DemoStore,
  session: DemoSession,
): SessionDepartmentAnalytics | null {
  const exam = examById(store, session.exam_id);
  const deptId = exam?.department_ids[0];
  const dept = deptId === undefined ? undefined : store.departments.find((d) => d.id === deptId);
  if (!exam || !dept) return null;
  const scored = (s: DemoSession) => s.status === "completed" && s.percentage_score !== null;
  const examDone = store.sessions.filter((s) => s.exam_id === exam.id && scored(s));
  const deptExamIds = new Set(
    store.exams.filter((e) => e.department_ids[0] === dept.id).map((e) => e.id),
  );
  const deptDone = store.sessions.filter((s) => deptExamIds.has(s.exam_id) && scored(s));
  const avg = (rows: DemoSession[]) =>
    rows.length
      ? round1(rows.reduce((sum, s) => sum + (s.percentage_score ?? 0), 0) / rows.length)
      : null;
  const rate = (rows: DemoSession[]) =>
    rows.length ? round1((rows.filter((s) => s.passed).length / rows.length) * 100) : null;
  const yours = session.percentage_score;
  const below =
    yours === null ? 0 : deptDone.filter((s) => (s.percentage_score ?? 0) < yours).length;
  const deptAvg = avg(deptDone);
  return {
    department_id: dept.id,
    department_name: dept.name,
    department_abbreviation: dept.abbreviation,
    exam_average_score: avg(examDone),
    exam_pass_rate: rate(examDone),
    exam_completed_sessions: examDone.length,
    department_average_score: deptAvg,
    department_pass_rate: rate(deptDone),
    department_completed_sessions: deptDone.length,
    score_vs_department_avg: yours !== null && deptAvg !== null ? round1(yours - deptAvg) : null,
    percentile_in_department:
      yours !== null && deptDone.length ? Math.round((below / deptDone.length) * 100) : null,
  };
}
