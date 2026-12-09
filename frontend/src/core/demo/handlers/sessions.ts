import type { Question } from "@/shared/types/api";
import { emitBus } from "../bus";
import {
  type Ctx,
  type DemoReply,
  HttpError,
  bodyObject,
  created,
  fail,
  invalid,
  isStaff,
  notFound,
  ok,
  paginate,
  requirePermission,
  requireStaff,
  requireStudent,
  toBool,
  toInt,
  toStr,
} from "../http";
import { currentEbi } from "../live";
import {
  isLive,
  isoAt,
  needsManualGrading,
  remainingSeconds,
  scoreSession,
  totalSeconds,
} from "../logic";
import { examQuestions, isOpenForTaking } from "../logic";
import { Rng, hashString, round1 } from "../prng";
import { type Route, route } from "../route";
import { snapshotRow } from "../seed";
import type { DemoExam, DemoResponse, DemoSession } from "../store";
import { nextId } from "../store";
import {
  attemptsRemaining,
  examById,
  sessionById,
  sessionListRow,
  sessionPayload,
  sessionResponses,
} from "../views";

const REFUSAL_CODES: Record<string, string> = {
  paused: "session_paused",
  terminated: "session_terminated",
  expired: "session_expired",
  completed: "session_submitted",
  pending_review: "session_submitted",
};

function refusal(session: DemoSession, message: string): never {
  const terminated = session.status === "terminated";
  throw new HttpError(400, {
    error: terminated ? "This exam was terminated by your proctor." : message,
    detail: terminated ? "This exam was terminated by your proctor." : message,
    code: REFUSAL_CODES[session.status] ?? "session_not_in_progress",
  });
}

function loadSession(ctx: Ctx): { session: DemoSession; exam: DemoExam } {
  const session = sessionById(ctx.store, String(ctx.params[0]));
  if (!session) return notFound("Session not found.");
  if (!isStaff(ctx.user) && session.user_id !== ctx.user.id) return notFound("Session not found.");
  const exam = examById(ctx.store, session.exam_id);
  if (!exam) return notFound("Exam not found.");
  return { session, exam };
}

function ownSession(ctx: Ctx): { session: DemoSession; exam: DemoExam } {
  const found = loadSession(ctx);
  if (found.session.user_id !== ctx.user.id) fail(403, "This is not your session.");
  return found;
}

/** Shuffle the question order / option order the way the backend does when an attempt is created. */
function buildOrders(exam: DemoExam, questions: Question[], seed: string) {
  const rng = new Rng(seed);
  const ordered = exam.shuffle_questions ? rng.shuffle(questions) : questions;
  const optionOrder: Record<string, string[]> = {};
  if (exam.shuffle_options) {
    for (const q of ordered) {
      if (q.question_type === "multiple_choice" && q.shuffle_options_override !== false) {
        optionOrder[String(q.id)] = rng.shuffle((q.options ?? []).map((o) => o.text));
      }
    }
  }
  return { questionOrder: ordered.map((q) => q.id), optionOrder };
}

// --- list / read ---------------------------------------------------------------

const listSessions = (ctx: Ctx): DemoReply => {
  const q = ctx.req.query;
  let rows = ctx.store.sessions.filter((s) => s.status !== "setup" || s.user_id === ctx.user.id);
  if (!isStaff(ctx.user)) rows = rows.filter((s) => s.user_id === ctx.user.id);
  const status = q.get("status");
  if (status) rows = rows.filter((s) => status.split(",").includes(s.status));
  const exam = q.get("exam");
  if (exam) rows = rows.filter((s) => String(s.exam_id) === exam);
  const user = q.get("user");
  if (user) rows = rows.filter((s) => String(s.user_id) === user);
  rows = [...rows].sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
  const list = rows.map((s) => sessionListRow(ctx.store, s, ctx.user, ctx.now));
  return ok(paginate(list, q, 100));
};

const getSession = (ctx: Ctx): DemoReply => {
  const { session } = loadSession(ctx);
  return ok(sessionPayload(ctx.store, session, ctx.user, ctx.now));
};

// --- lifecycle ------------------------------------------------------------------

function startClock(session: DemoSession, exam: DemoExam, now: number): void {
  session.status = "in_progress";
  session.exam_started_at = isoAt(now);
  session.deadline_at = isoAt(now + session.time_remaining * 1000);
  session.paused_at = null;
  session.pause_reason = "";
  session.live = {
    baseEbi: 90 + (hashString(session.id) % 7),
    seed: hashString(session.id) % 900,
    loop: false,
    elapsedAtLoad: 0,
    loadedAt: now,
    extraEvents: 0,
  };
  session.ebi_average = session.live.baseEbi;
  void exam;
}

const startSession = (ctx: Ctx): DemoReply => {
  requireStudent(ctx);
  const examId = toInt(bodyObject(ctx.req).exam);
  const exam = examById(ctx.store, examId);
  if (!exam || exam.status !== "active") fail(400, "This exam is not available.");
  const target = exam as DemoExam;
  if (!isOpenForTaking(target, ctx.now)) fail(400, "This exam is not open right now.");

  const mine = ctx.store.sessions.filter((s) => s.user_id === ctx.user.id);
  const live = mine.find((s) => isLive(s));
  if (live) {
    const body = {
      error:
        live.exam_id === examId
          ? "You already have this exam in progress."
          : "You already have another exam in progress.",
      code: "session_not_in_progress",
    };
    throw new HttpError(400, { ...body, detail: body.error });
  }
  const existingSetup = mine.find((s) => s.exam_id === examId && s.status === "setup");
  if (existingSetup) {
    existingSetup.started_at = isoAt(ctx.now);
    return ok({ session: sessionPayload(ctx.store, existingSetup, ctx.user, ctx.now) });
  }
  if (attemptsRemaining(ctx.store, target, ctx.user.id) < 1) {
    fail(400, "You have no attempts remaining for this exam.");
  }

  const assignment = (ctx.store.assignments[examId] ?? []).find((a) => a.user === ctx.user.id);
  const extra = assignment?.extra_time_minutes ?? 0;
  const questions = examQuestions(ctx.store, examId);
  const id = new Rng(
    `session-${ctx.user.id}-${examId}-${ctx.store.sessions.length}-${ctx.now}`,
  ).uuid();
  const orders = buildOrders(target, questions, id);
  const session: DemoSession = {
    id,
    user_id: ctx.user.id,
    exam_id: examId,
    status: "setup",
    started_at: isoAt(ctx.now),
    exam_started_at: null,
    submitted_at: null,
    deadline_at: null,
    time_remaining: (target.duration_minutes + extra) * 60,
    paused_at: null,
    pause_reason: "",
    accommodation_extra_minutes: extra,
    question_order: orders.questionOrder,
    option_order: orders.optionOrder,
    responses: [],
    total_score: null,
    percentage_score: null,
    passed: null,
    seat_label: null,
    ebi_average: null,
    ebi_sample_count: 0,
    events: {},
    session_logs: [],
  };
  ctx.store.sessions.push(session);
  // An exam without monitoring has no camera setup: the clock starts straight away.
  if (!target.monitoring_enabled) startClock(session, target, ctx.now);
  return created({ session: sessionPayload(ctx.store, session, ctx.user, ctx.now) });
};

const beginSession = (ctx: Ctx): DemoReply => {
  const { session, exam } = ownSession(ctx);
  if (session.status === "in_progress") {
    return ok({ session: sessionPayload(ctx.store, session, ctx.user, ctx.now) });
  }
  if (session.status !== "setup") refusal(session, "This session cannot be started.");
  startClock(session, exam, ctx.now);
  return ok({ session: sessionPayload(ctx.store, session, ctx.user, ctx.now) });
};

const cancelSetup = (ctx: Ctx): DemoReply => {
  const { session } = ownSession(ctx);
  if (session.status === "setup") {
    ctx.store.sessions = ctx.store.sessions.filter((s) => s.id !== session.id);
  }
  return ok({ message: "Setup cancelled." });
};

const heartbeat = (ctx: Ctx): DemoReply => {
  const { session, exam } = loadSession(ctx);
  const remaining = remainingSeconds(exam, session, ctx.now);
  return ok({
    server_now: isoAt(ctx.now),
    deadline_at: session.status === "in_progress" ? isoAt(ctx.now + remaining * 1000) : null,
    time_remaining_seconds: remaining,
    status: session.status,
    pause_reason: session.pause_reason,
  });
};

const logEvent = (ctx: Ctx): DemoReply => {
  const { session } = loadSession(ctx);
  const body = bodyObject(ctx.req);
  session.session_logs.push({
    event_type: toStr(body.event_type, "event"),
    details: (body.details as Record<string, unknown>) ?? {},
    created_at: isoAt(ctx.now),
  });
  return ok({ status: "logged" });
};

const saveResponses = (ctx: Ctx): DemoReply => {
  const { session } = ownSession(ctx);
  if (session.status !== "in_progress") refusal(session, "This exam is not in progress.");
  const items = (bodyObject(ctx.req).responses as Record<string, unknown>[] | undefined) ?? [];
  if (!items.length) invalid({ responses: "Provide at least one response." });
  const valid = new Set(session.question_order);
  let saved = 0;
  for (const item of items) {
    const questionId = toInt(item.question_id);
    if (!valid.has(questionId))
      invalid({ responses: `Question ${questionId} is not part of this attempt.` });
    upsertResponse(ctx, session, questionId, item);
    saved += 1;
  }
  return ok({ saved });
};

function upsertResponse(
  ctx: Ctx,
  session: DemoSession,
  questionId: number,
  item: Record<string, unknown>,
): DemoResponse {
  let response = session.responses.find((r) => r.question === questionId);
  if (!response) {
    response = {
      id: nextId(ctx.store, "response"),
      question: questionId,
      answer_text: "",
      time_spent: 0,
      is_correct: false,
      flagged_for_review: false,
      points_awarded: null,
      grader_comment: "",
    };
    session.responses.push(response);
  }
  response.answer_text = toStr(item.answer_text);
  response.time_spent = toInt(item.time_spent, response.time_spent);
  response.flagged_for_review = toBool(item.flagged_for_review);
  return response;
}

function finish(
  ctx: Ctx,
  session: DemoSession,
  exam: DemoExam,
  timeRemaining: number | null,
): void {
  scoreSession(ctx.store, session, exam, () => nextId(ctx.store, "response"));
  session.status = needsManualGrading(session) ? "pending_review" : "completed";
  session.submitted_at = isoAt(ctx.now);
  session.time_remaining = timeRemaining ?? remainingSeconds(exam, session, ctx.now);
  session.deadline_at = null;
  if (session.live) {
    session.ebi_average = round1(currentEbi(session, ctx.now) ?? session.live.baseEbi);
    session.ebi_sample_count = Math.max(
      1,
      Math.round(totalSeconds(exam, session) - session.time_remaining),
    );
  }
}

const submitSession = (ctx: Ctx): DemoReply => {
  const { session, exam } = ownSession(ctx);
  if (session.status !== "in_progress") refusal(session, "This exam can no longer be submitted.");
  const body = bodyObject(ctx.req);
  const items = (body.responses as Record<string, unknown>[] | undefined) ?? [];
  const valid = new Set(session.question_order);
  for (const item of items) {
    const questionId = toInt(item.question_id);
    if (valid.has(questionId)) upsertResponse(ctx, session, questionId, item);
  }
  finish(
    ctx,
    session,
    exam,
    typeof body.time_remaining === "number" ? Math.max(0, body.time_remaining) : null,
  );
  return ok({
    message: "Exam submitted successfully",
    session: sessionPayload(ctx.store, session, ctx.user, ctx.now),
    results: {
      total_score: session.total_score,
      percentage_score: session.percentage_score ?? 0,
      passed: session.passed,
      responses_count: session.responses.length,
      status: session.status,
    },
  });
};

const recalculate = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  const { session, exam } = loadSession(ctx);
  scoreSession(ctx.store, session, exam, () => nextId(ctx.store, "response"));
  return ok(sessionPayload(ctx.store, session, ctx.user, ctx.now));
};

// --- proctor actions ---------------------------------------------------------------

function publishState(session: DemoSession, exam: DemoExam, now: number): void {
  emitBus("session_state", {
    session_id: session.id,
    status: session.status,
    time_remaining_seconds: remainingSeconds(exam, session, now),
    pause_reason: session.pause_reason,
  });
}

const pauseSession = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  requirePermission(ctx, "sessions.pause");
  const { session, exam } = loadSession(ctx);
  if (session.status !== "in_progress") fail(400, "Only a running exam can be paused.");
  const remaining = remainingSeconds(exam, session, ctx.now);
  session.time_remaining = remaining;
  session.status = "paused";
  session.paused_at = isoAt(ctx.now);
  session.deadline_at = null;
  session.pause_reason = toStr(bodyObject(ctx.req).reason).trim();
  if (session.live?.loop) {
    session.live.elapsedAtLoad = totalSeconds(exam, session) - remaining;
  }
  publishState(session, exam, ctx.now);
  return ok({ message: "Session paused.", status: "paused", time_remaining_seconds: remaining });
};

const resumeSession = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  requirePermission(ctx, "sessions.pause");
  const { session, exam } = loadSession(ctx);
  if (session.status !== "paused") fail(400, "Only a paused exam can be resumed.");
  session.status = "in_progress";
  session.paused_at = null;
  session.pause_reason = "";
  session.deadline_at = isoAt(ctx.now + session.time_remaining * 1000);
  if (session.live) {
    session.live.loadedAt = ctx.now;
    if (session.live.loop)
      session.live.elapsedAtLoad = totalSeconds(exam, session) - session.time_remaining;
  }
  publishState(session, exam, ctx.now);
  return ok({
    message: "Session resumed.",
    status: "in_progress",
    time_remaining_seconds: remainingSeconds(exam, session, ctx.now),
  });
};

const terminateSession = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  requirePermission(ctx, "sessions.terminate");
  const { session, exam } = loadSession(ctx);
  if (!isLive(session) && session.status !== "setup") fail(400, "This session has already ended.");
  const remaining = remainingSeconds(exam, session, ctx.now);
  session.status = "terminated";
  session.submitted_at = isoAt(ctx.now);
  session.time_remaining = remaining;
  session.deadline_at = null;
  session.percentage_score = null;
  session.total_score = null;
  session.passed = null;
  const alert = ctx.store.alerts.filter((a) => a.session === session.id).at(-1) ?? null;
  ctx.store.snapshots.push(
    snapshotRow(
      ctx.store,
      session,
      "termination",
      ctx.now - 6_000,
      alert,
      "Last frames before termination",
    ),
    snapshotRow(
      ctx.store,
      session,
      "termination",
      ctx.now - 1_000,
      alert,
      "Last frames before termination",
    ),
  );
  publishState(session, exam, ctx.now);
  return ok({ message: "Session terminated." });
};

// --- grading ------------------------------------------------------------------------

const gradeResponse = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  requirePermission(ctx, "sessions.grade");
  const responseId = Number(ctx.params[0]);
  const session = ctx.store.sessions.find((s) => s.responses.some((r) => r.id === responseId));
  const response = session?.responses.find((r) => r.id === responseId);
  if (!session || !response) return notFound("Response not found.");
  const exam = examById(ctx.store, session.exam_id) as DemoExam;
  const question = (ctx.store.questions[exam.id] ?? []).find((q) => q.id === response.question);
  const body = bodyObject(ctx.req);
  if ("points_awarded" in body && body.points_awarded !== null) {
    const points = Number(body.points_awarded);
    if (points < 0) invalid({ points_awarded: "Cannot be negative." });
    if (question && points > question.points)
      invalid({ points_awarded: `Cannot exceed ${question.points} points.` });
    response.points_awarded = points;
  }
  if ("is_correct" in body) response.is_correct = toBool(body.is_correct);
  if ("grader_comment" in body) response.grader_comment = toStr(body.grader_comment);
  if ("flagged_for_review" in body) response.flagged_for_review = toBool(body.flagged_for_review);
  if (session.status === "pending_review" || session.status === "completed") {
    scoreSession(ctx.store, session, exam, () => nextId(ctx.store, "response"));
    if (session.status === "pending_review" && !needsManualGrading(session))
      session.status = "completed";
  }
  const row = sessionResponses(ctx.store, session, exam, ctx.user, ctx.now).find(
    (r) => r.id === responseId,
  );
  return ok(row);
};

export const sessionRoutes: Route[] = [
  route("GET", "/sessions/", listSessions),
  route("POST", "/sessions/start/", startSession),
  route("GET", "/sessions/{s}/", getSession),
  route("POST", "/sessions/{s}/begin/", beginSession),
  route("POST", "/sessions/{s}/cancel-setup/", cancelSetup),
  route("POST", "/sessions/{s}/heartbeat/", heartbeat),
  route("POST", "/sessions/{s}/log-event/", logEvent),
  route("PATCH", "/sessions/{s}/responses/", saveResponses),
  route("POST", "/sessions/{s}/submit/", submitSession),
  route("POST", "/sessions/{s}/recalculate/", recalculate),
  route("POST", "/sessions/{s}/pause/", pauseSession),
  route("POST", "/sessions/{s}/resume/", resumeSession),
  route("POST", "/sessions/{s}/terminate/", terminateSession),
  route("PATCH", "/responses/{n}/grade/", gradeResponse),
];
