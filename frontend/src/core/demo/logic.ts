/**
 * Business rules the real backend applies, re-implemented over the in-memory
 * store: grading, scoring, the exam clock, schedule state and publish
 * readiness. Mirrors backend/features/{session,exams}.
 */
import type { PublishReadiness, Question } from "@/shared/types/api";
import type { DemoExam, DemoResponse, DemoSession, DemoStore } from "./store";

export const isoAt = (ms: number): string => new Date(ms).toISOString();

export const SCHOOL_YEAR_START_MONTH = 6;

export function optionText(opt: unknown): string {
  if (opt && typeof opt === "object") return String((opt as { text?: unknown }).text ?? "");
  return String(opt ?? "");
}

function normalize(question: Question, text: string): string {
  let value = text ?? "";
  if (question.trim_whitespace !== false) value = value.trim();
  if (!question.case_sensitive) value = value.toLowerCase();
  return value;
}

/** Is a short answer one of the accepted answers (same matching as the backend). */
export function matchesShortAnswer(question: Question, answer: string): boolean {
  const candidates = [question.correct_answer ?? "", ...(question.acceptable_answers ?? [])];
  const given = normalize(question, answer);
  return candidates.some((candidate) => {
    if (!candidate) return false;
    let norm = candidate.trim();
    if (!question.case_sensitive) norm = norm.toLowerCase();
    return given === norm;
  });
}

export interface Checked {
  is_correct: boolean;
  flagged: boolean;
}

/** Auto-check a response the way `Response.check_correctness` does. */
export function checkAnswer(question: Question, answer: string, userFlag: boolean): Checked {
  const text = answer ?? "";
  const open = question.question_type === "short_answer" || question.question_type === "essay";
  if (!text.trim()) return { is_correct: false, flagged: open ? false : userFlag };
  switch (question.question_type) {
    case "multiple_choice":
    case "true_false":
      return {
        is_correct:
          normalize(question, text) === normalize(question, question.correct_answer ?? ""),
        flagged: userFlag,
      };
    case "short_answer":
      return matchesShortAnswer(question, text)
        ? { is_correct: true, flagged: false }
        : { is_correct: false, flagged: true };
    default:
      return { is_correct: false, flagged: true };
  }
}

export function examQuestions(store: DemoStore, examId: number): Question[] {
  return [...(store.questions[examId] ?? [])].sort((a, b) => a.order - b.order);
}

export function presentedQuestions(store: DemoStore, session: DemoSession): Question[] {
  const all = store.questions[session.exam_id] ?? [];
  if (!session.question_order.length) return examQuestions(store, session.exam_id);
  const byId = new Map(all.map((q) => [q.id, q]));
  return session.question_order.map((id) => byId.get(id)).filter((q): q is Question => Boolean(q));
}

export function responseFor(session: DemoSession, questionId: number): DemoResponse | undefined {
  return session.responses.find((r) => r.question === questionId);
}

/**
 * Fill gaps, auto-check every response and compute the totals, like
 * `submit_session_with_responses` + `calculate_score`. Leaves `status` to the caller.
 */
export function scoreSession(
  store: DemoStore,
  session: DemoSession,
  exam: DemoExam,
  nextResponseId: () => number,
): void {
  const questions = presentedQuestions(store, session);
  let total = 0;
  let earned = 0;
  for (const q of questions) {
    let response = responseFor(session, q.id);
    if (!response) {
      response = {
        id: nextResponseId(),
        question: q.id,
        answer_text: "",
        time_spent: 0,
        is_correct: false,
        flagged_for_review: false,
        points_awarded: null,
        grader_comment: "",
      };
      session.responses.push(response);
    }
    if (response.points_awarded === null) {
      const checked = checkAnswer(q, response.answer_text, response.flagged_for_review);
      response.is_correct = checked.is_correct;
      response.flagged_for_review = checked.flagged;
      // A flag the examinee set on an auto-gradable item is a bookmark, not a
      // request for a human grader: settle it so it does not hold the score back.
      const autoGradable =
        q.question_type === "multiple_choice" ||
        q.question_type === "true_false" ||
        (q.question_type === "short_answer" && checked.is_correct);
      if (autoGradable && response.flagged_for_review) {
        response.points_awarded = checked.is_correct ? q.points : 0;
      }
    }
    const answered = Boolean(response.answer_text.trim()) || response.points_awarded !== null;
    if (!answered && !exam.unanswered_counts_as_wrong) continue;
    total += q.points;
    if (response.points_awarded !== null) earned += response.points_awarded;
    else if (response.is_correct) earned += q.points;
  }
  session.total_score = earned;
  if (total > 0) {
    session.percentage_score = Math.round((earned / total) * 10000) / 100;
    session.passed = session.percentage_score >= exam.passing_score;
  } else {
    session.percentage_score = 0;
    session.passed = false;
  }
}

export function needsManualGrading(session: DemoSession): boolean {
  return session.responses.some((r) => r.flagged_for_review && r.points_awarded === null);
}

// --- clock ------------------------------------------------------------------

export function totalSeconds(exam: DemoExam, session: DemoSession): number {
  return (exam.duration_minutes + (session.accommodation_extra_minutes || 0)) * 60;
}

/** Seconds left on the exam clock right now. */
export function remainingSeconds(exam: DemoExam, session: DemoSession, now: number): number {
  if (session.status !== "in_progress") return Math.max(0, Math.round(session.time_remaining));
  if (session.live?.loop) {
    const total = totalSeconds(exam, session);
    const cycle = Math.max(600, total - 120);
    const elapsed = (session.live.elapsedAtLoad + (now - session.live.loadedAt) / 1000) % cycle;
    return Math.max(0, Math.round(total - elapsed));
  }
  if (session.deadline_at) {
    return Math.max(0, Math.round((Date.parse(session.deadline_at) - now) / 1000));
  }
  return Math.max(0, Math.round(session.time_remaining));
}

// --- exam state -------------------------------------------------------------

export function scheduleState(
  exam: DemoExam,
  now: number,
): "upcoming" | "active" | "closed" | "expired" | null {
  if (exam.status === "draft") return null;
  if (exam.status === "archived") return "closed";
  if (exam.available_from && now < Date.parse(exam.available_from)) return "upcoming";
  if (exam.available_until && now > Date.parse(exam.available_until)) return "expired";
  return "active";
}

export function isOpenForTaking(exam: DemoExam, now: number): boolean {
  return exam.status === "active" && scheduleState(exam, now) === "active";
}

export function isLive(session: DemoSession): boolean {
  return session.status === "in_progress" || session.status === "paused";
}

export function hasLiveAttempt(store: DemoStore, examId: number): boolean {
  return store.sessions.some((s) => s.exam_id === examId && isLive(s));
}

export function hasAnySession(store: DemoStore, examId: number): boolean {
  return store.sessions.some((s) => s.exam_id === examId && s.status !== "setup");
}

export type EditLock = "ongoing" | "published" | "archived" | null;

export const EDIT_LOCK_MESSAGES: Record<Exclude<EditLock, null>, string> = {
  ongoing:
    "Exam in progress: only candidates can be edited. Questions, content and settings are locked while examinees may be taking it.",
  published:
    "This exam is published. Unpublish this exam to edit it, then publish it again when your changes are ready.",
  archived: "This exam is archived. Restore it from the archive to edit it.",
};

export function editLock(store: DemoStore, exam: DemoExam, now: number): EditLock {
  if (exam.status === "archived") return "archived";
  if (exam.status === "active") {
    const started = exam.available_from ? now >= Date.parse(exam.available_from) : true;
    return started || hasLiveAttempt(store, exam.id) ? "ongoing" : "published";
  }
  return null;
}

export function canUnpublish(store: DemoStore, exam: DemoExam, now: number): boolean {
  return (
    exam.status === "active" &&
    editLock(store, exam, now) !== "ongoing" &&
    !hasAnySession(store, exam.id)
  );
}

export function unpublishBlockReason(store: DemoStore, exam: DemoExam, now: number): string | null {
  if (editLock(store, exam, now) === "ongoing") {
    return "This exam is ongoing, so it can no longer be unpublished. Archive it instead.";
  }
  if (hasAnySession(store, exam.id)) {
    return "This exam already has attempts, so it can no longer be unpublished. Archive it and duplicate it instead.";
  }
  return null;
}

export function readiness(store: DemoStore, exam: DemoExam): PublishReadiness {
  const issues: string[] = [];
  const warnings: string[] = [];
  const questions = examQuestions(store, exam.id);
  if (!questions.length) issues.push("Add at least one question before publishing.");
  if (!exam.title.trim()) issues.push("Exam title is required.");
  if (exam.duration_minutes < 1) issues.push("Set a valid exam duration.");
  if (!exam.available_from) issues.push("Set an opening date before publishing.");
  if (!exam.available_until) issues.push("Set a closing date before publishing.");
  if (exam.available_from && exam.available_until) {
    if (Date.parse(exam.available_until) <= Date.parse(exam.available_from)) {
      issues.push("Schedule end must be after the start time.");
    }
  }
  let totalPoints = 0;
  for (const q of questions) {
    const label = `Question ${q.order}`;
    if (!q.question_text.trim()) issues.push(`${label}: missing question text.`);
    if (q.points < 1) warnings.push(`${label}: points should be at least 1.`);
    totalPoints += q.points;
    if (q.question_type === "multiple_choice") {
      const texts = (q.options ?? []).map(optionText);
      if (texts.filter(Boolean).length < 2) {
        issues.push(`${label}: multiple choice needs at least 2 options.`);
      } else if (!texts.includes(q.correct_answer ?? "")) {
        issues.push(`${label}: correct answer must match an option.`);
      }
    } else if (q.question_type === "true_false") {
      if (!["true", "false"].includes((q.correct_answer ?? "").toLowerCase())) {
        issues.push(`${label}: true/false answer must be 'true' or 'false'.`);
      }
    } else if (!(q.correct_answer ?? "").trim()) {
      issues.push(`${label}: missing answer key.`);
    }
  }
  if (questions.length < 5) {
    warnings.push(`Only ${questions.length} question(s) - entrance exams often use more items.`);
  }
  return {
    ready: issues.length === 0,
    issues,
    warnings,
    question_count: questions.length,
    total_points: totalPoints,
  };
}

// --- school years -----------------------------------------------------------

export function schoolYearOf(ms: number): number {
  const d = new Date(ms);
  return d.getUTCFullYear() - (d.getUTCMonth() + 1 < SCHOOL_YEAR_START_MONTH ? 1 : 0);
}

export function schoolYearLabel(start: number): string {
  return `${start}-${start + 1}`;
}

export function schoolYearPeriod(start: number): { first: string; last: string } {
  const pad = (n: number) => String(n).padStart(2, "0");
  const m = pad(SCHOOL_YEAR_START_MONTH);
  const end = new Date(Date.UTC(start + 1, SCHOOL_YEAR_START_MONTH - 1, 0));
  return {
    first: `${start}-${m}-01`,
    last: `${end.getUTCFullYear()}-${pad(end.getUTCMonth() + 1)}-${pad(end.getUTCDate())}`,
  };
}
