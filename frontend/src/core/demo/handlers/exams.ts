import type {
  CompletedExaminee,
  CompletedExamineesResponse,
  ExamSection,
  Question,
  QuestionAttachment,
} from "@/shared/types/api";
import { placeholderImageUrl } from "../art";
import {
  type Ctx,
  type DemoReply,
  bodyObject,
  can,
  created,
  fail,
  getFile,
  invalid,
  isStaff,
  noContent,
  notFound,
  ok,
  paginate,
  readFileAsDataUrl,
  requirePermission,
  requireStaff,
  toBool,
  toInt,
  toStr,
} from "../http";
import {
  EDIT_LOCK_MESSAGES,
  editLock,
  examQuestions,
  isoAt,
  optionText,
  readiness,
  unpublishBlockReason,
} from "../logic";
import { type Route, route } from "../route";
import { type DemoExam, type DemoUser, nextId } from "../store";
import {
  examById,
  examDetail,
  examListRow,
  examMine,
  examTake,
  fullName,
  userById,
} from "../views";

// --- helpers ---------------------------------------------------------------------

function loadExam(ctx: Ctx, index = 0): DemoExam {
  const exam = examById(ctx.store, Number(ctx.params[index]));
  if (!exam) return notFound("Exam not found.");
  return exam;
}

/** Exams a user may open at all: staff see everything, examinees only published exams. */
function visibleTo(user: DemoUser, exam: DemoExam): boolean {
  return isStaff(user) || exam.status === "active";
}

function assertCanModify(ctx: Ctx, exam: DemoExam): void {
  requireStaff(ctx);
  if (ctx.user.role === "ADMIN" || can(ctx, "exams.update-any")) return;
  if (exam.created_by !== ctx.user.id || !can(ctx, "exams.update")) {
    fail(403, "You can only modify exams you created.");
  }
}

/** Questions, content and settings are only editable on a draft nobody is taking. */
function assertEditable(ctx: Ctx, exam: DemoExam): void {
  const lock = editLock(ctx.store, exam, ctx.now);
  if (lock) invalid({ status: EDIT_LOCK_MESSAGES[lock] });
}

function touchExam(ctx: Ctx, exam: DemoExam): void {
  exam.updated_at = isoAt(ctx.now);
}

const asDate = (value: unknown): string | null => {
  if (value === null || value === undefined || value === "") return null;
  const ms = Date.parse(String(value));
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
};

function applyExamFields(ctx: Ctx, exam: DemoExam, body: Record<string, unknown>): void {
  const has = (key: string) => key in body;
  if (has("title")) {
    const title = toStr(body.title).trim();
    if (!title) invalid({ title: "This field may not be blank." });
    exam.title = title;
  }
  if (has("description")) exam.description = toStr(body.description);
  if (has("instructions")) exam.instructions = toStr(body.instructions);
  if (has("exam_code")) exam.exam_code = toStr(body.exam_code).trim() || null;
  if (has("duration_minutes")) {
    const minutes = toInt(body.duration_minutes, exam.duration_minutes);
    if (minutes < 1)
      invalid({ duration_minutes: "Ensure this value is greater than or equal to 1." });
    exam.duration_minutes = minutes;
  }
  if (has("passing_score")) {
    const score = Number(body.passing_score);
    if (!(score >= 0 && score <= 100))
      invalid({ passing_score: "Enter a score between 0 and 100." });
    exam.passing_score = score;
  }
  if (has("max_attempts")) exam.max_attempts = Math.max(1, toInt(body.max_attempts, 1));
  if (has("max_tab_switches")) {
    exam.max_tab_switches =
      body.max_tab_switches === null || body.max_tab_switches === ""
        ? null
        : toInt(body.max_tab_switches);
  }
  if (has("available_from")) exam.available_from = asDate(body.available_from);
  if (has("available_until")) exam.available_until = asDate(body.available_until);
  if (has("results_release_at")) exam.results_release_at = asDate(body.results_release_at);
  for (const key of [
    "monitoring_enabled",
    "shuffle_questions",
    "shuffle_options",
    "disable_copy_paste",
    "unanswered_counts_as_wrong",
    "requires_assignment",
    "exclude_completed_examinees",
    "is_practice",
  ] as const) {
    if (has(key)) exam[key] = toBool(body[key], exam[key]);
  }
  if (
    has("show_correct_answers") &&
    ["never", "after_release", "immediately"].includes(toStr(body.show_correct_answers))
  ) {
    exam.show_correct_answers = body.show_correct_answers as DemoExam["show_correct_answers"];
  }
  if (
    has("presentation_mode") &&
    ["one_per_page", "section_per_page", "scroll_all"].includes(toStr(body.presentation_mode))
  ) {
    exam.presentation_mode = body.presentation_mode as DemoExam["presentation_mode"];
  }
  if (has("department_ids") && Array.isArray(body.department_ids)) {
    exam.department_ids = (body.department_ids as unknown[])
      .map((v) => toInt(v))
      .filter((id) => ctx.store.departments.some((d) => d.id === id));
  } else if (has("department_id") && body.department_id !== null) {
    const id = toInt(body.department_id);
    if (ctx.store.departments.some((d) => d.id === id)) exam.department_ids = [id];
  }
  if (has("category_id") || has("category")) {
    const raw = has("category_id") ? body.category_id : body.category;
    const id = raw === null || raw === "" || raw === undefined ? null : toInt(raw);
    exam.category_id = id !== null && ctx.store.categories.some((c) => c.id === id) ? id : null;
  }
  if (
    exam.available_from &&
    exam.available_until &&
    Date.parse(exam.available_until) <= Date.parse(exam.available_from)
  ) {
    invalid({ available_until: "The closing date must be after the opening date." });
  }
}

function listForViewer(ctx: Ctx) {
  const q = ctx.req.query;
  let rows = ctx.store.exams.filter((e) => visibleTo(ctx.user, e));
  const status = q.get("status");
  if (status) rows = rows.filter((e) => status.split(",").includes(e.status));
  const category = q.get("category");
  if (category) rows = rows.filter((e) => String(e.category_id) === category);
  const dept = q.get("departments");
  if (dept) rows = rows.filter((e) => e.department_ids.map(String).includes(dept));
  const search = (q.get("search") ?? "").trim().toLowerCase();
  if (search) {
    rows = rows.filter((e) =>
      `${e.title} ${e.description} ${e.exam_code ?? ""}`.toLowerCase().includes(search),
    );
  }
  const ordering = q.get("ordering") ?? "-created_at";
  const desc = ordering.startsWith("-");
  const key = ordering.replace(/^-/, "") as
    | "created_at"
    | "title"
    | "available_from"
    | "available_until";
  rows = [...rows].sort((a, b) => {
    const av = String(a[key] ?? "");
    const bv = String(b[key] ?? "");
    return desc ? bv.localeCompare(av) : av.localeCompare(bv);
  });
  return rows;
}

// --- exam CRUD -------------------------------------------------------------------

const listExams = (ctx: Ctx): DemoReply => {
  const rows = listForViewer(ctx).map((e) => examListRow(ctx.store, e, ctx.now));
  return ok(paginate(rows, ctx.req.query));
};

const mineExams = (ctx: Ctx): DemoReply =>
  ok(
    ctx.store.exams
      .filter((e) => e.status === "active")
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .map((e) => examMine(ctx.store, e, ctx.now, ctx.user.id)),
  );

const getExam = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  if (!visibleTo(ctx.user, exam)) notFound("Exam not found.");
  if (isStaff(ctx.user)) return ok(examDetail(ctx.store, exam, ctx.now));
  return ok(examTake(ctx.store, exam, ctx.now));
};

const createExam = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  requirePermission(ctx, "exams.create");
  const body = bodyObject(ctx.req);
  const title = toStr(body.title).trim();
  if (!title) invalid({ title: "This field is required." });
  const now = isoAt(ctx.now);
  const exam: DemoExam = {
    id: nextId(ctx.store, "exam"),
    title,
    description: "",
    instructions: "",
    exam_code: null,
    department_ids: [],
    category_id: null,
    duration_minutes: 60,
    passing_score: 60,
    status: "draft",
    pre_archive_status: "draft",
    available_from: null,
    available_until: null,
    max_attempts: 1,
    monitoring_enabled: true,
    shuffle_questions: false,
    shuffle_options: false,
    disable_copy_paste: false,
    unanswered_counts_as_wrong: true,
    requires_assignment: false,
    exclude_completed_examinees: false,
    results_release_at: null,
    show_correct_answers: "after_release",
    is_practice: false,
    presentation_mode: "one_per_page",
    max_tab_switches: null,
    created_by: ctx.user.id,
    created_at: now,
    updated_at: now,
    approval_status: "not_submitted",
    submitted_by: null,
    submitted_at: null,
    reviewed_by: null,
    reviewed_at: null,
    rejection_note: "",
    approval_events: [],
  };
  applyExamFields(ctx, exam, body);
  if (!exam.exam_code) {
    const dept = ctx.store.departments.find((d) => d.id === exam.department_ids[0]);
    exam.exam_code = `KE-${dept?.abbreviation ?? "GEN"}-${String(exam.id * 7 + 100)}`;
  }
  ctx.store.exams.push(exam);
  ctx.store.questions[exam.id] = [];
  ctx.store.sections[exam.id] = [];
  ctx.store.pools[exam.id] = [];
  ctx.store.assignments[exam.id] = [];
  return created(examDetail(ctx.store, exam, ctx.now));
};

const updateExam = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  applyExamFields(ctx, exam, bodyObject(ctx.req));
  touchExam(ctx, exam);
  return ok(examDetail(ctx.store, exam, ctx.now));
};

const deleteExam = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  if (ctx.store.sessions.some((s) => s.exam_id === exam.id && s.status !== "setup")) {
    fail(400, "This exam already has attempts and cannot be deleted. Archive it instead.");
  }
  ctx.store.exams = ctx.store.exams.filter((e) => e.id !== exam.id);
  delete ctx.store.questions[exam.id];
  return noContent();
};

// --- lifecycle -------------------------------------------------------------------

const lifecycle =
  (message: string, apply: (ctx: Ctx, exam: DemoExam) => void) =>
  (ctx: Ctx): DemoReply => {
    const exam = loadExam(ctx);
    assertCanModify(ctx, exam);
    apply(ctx, exam);
    touchExam(ctx, exam);
    return ok({ message, exam: examDetail(ctx.store, exam, ctx.now) });
  };

const publish = lifecycle("Exam published successfully.", (ctx, exam) => {
  if (exam.status === "active") invalid({ status: "This exam is already published." });
  assertEditable(ctx, exam);
  const report = readiness(ctx.store, exam);
  if (!report.ready) invalid({ publish: report.issues });
  exam.status = "active";
  if (exam.approval_status === "not_submitted") exam.approval_status = "approved";
});

const unpublish = lifecycle(
  "Exam unpublished and returned to draft. Make your changes, then publish it again when it's ready.",
  (ctx, exam) => {
    if (exam.status !== "active") invalid({ status: "Only a published exam can be unpublished." });
    const reason = unpublishBlockReason(ctx.store, exam, ctx.now);
    if (reason) invalid({ status: reason });
    exam.status = "draft";
    exam.approval_status = "not_submitted";
    exam.reviewed_by = null;
    exam.reviewed_at = null;
    exam.rejection_note = "";
    exam.approval_events.push({
      id: nextId(ctx.store, "event"),
      action: "unpublish",
      note: "",
      actor: ctx.user.id,
      actor_name: fullName(ctx.user),
      created_at: isoAt(ctx.now),
    });
  },
);

const archive = lifecycle("Exam archived.", (_ctx, exam) => {
  if (exam.status === "archived") invalid({ status: "This exam is already archived." });
  exam.pre_archive_status = exam.status === "active" ? "active" : "draft";
  exam.status = "archived";
});

const unarchive = lifecycle("Exam restored from the archive.", (_ctx, exam) => {
  if (exam.status !== "archived") invalid({ status: "Only an archived exam can be restored." });
  exam.status = exam.pre_archive_status;
});

const submitForReview = lifecycle("Exam submitted for review.", (ctx, exam) => {
  assertEditable(ctx, exam);
  if (exam.approval_status === "pending")
    invalid({ approval_status: "This exam is already pending review." });
  const report = readiness(ctx.store, exam);
  if (!report.ready) invalid({ submit: report.issues });
  exam.approval_status = "pending";
  exam.submitted_by = ctx.user.id;
  exam.submitted_at = isoAt(ctx.now);
  exam.rejection_note = "";
  exam.approval_events.push({
    id: nextId(ctx.store, "event"),
    action: "submit",
    note: "",
    actor: ctx.user.id,
    actor_name: fullName(ctx.user),
    created_at: isoAt(ctx.now),
  });
});

const approve = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  requirePermission(ctx, "exams.approve");
  if (exam.approval_status !== "pending")
    invalid({ approval_status: "This exam is not awaiting review." });
  exam.approval_status = "approved";
  exam.reviewed_by = ctx.user.id;
  exam.reviewed_at = isoAt(ctx.now);
  exam.approval_events.push({
    id: nextId(ctx.store, "event"),
    action: "approve",
    note: "",
    actor: ctx.user.id,
    actor_name: fullName(ctx.user),
    created_at: isoAt(ctx.now),
  });
  touchExam(ctx, exam);
  return ok({ message: "Exam approved.", exam: examDetail(ctx.store, exam, ctx.now) });
};

const reject = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  requirePermission(ctx, "exams.approve");
  const note = toStr(bodyObject(ctx.req).note).trim();
  if (!note) invalid({ note: "Add a note explaining what needs to change." });
  if (exam.approval_status !== "pending")
    invalid({ approval_status: "This exam is not awaiting review." });
  exam.approval_status = "rejected";
  exam.reviewed_by = ctx.user.id;
  exam.reviewed_at = isoAt(ctx.now);
  exam.rejection_note = note;
  exam.approval_events.push({
    id: nextId(ctx.store, "event"),
    action: "reject",
    note,
    actor: ctx.user.id,
    actor_name: fullName(ctx.user),
    created_at: isoAt(ctx.now),
  });
  touchExam(ctx, exam);
  return ok({
    message: "Exam sent back to the author.",
    exam: examDetail(ctx.store, exam, ctx.now),
  });
};

const pendingReview = (ctx: Ctx): DemoReply => {
  requirePermission(ctx, "exams.approve");
  const rows = ctx.store.exams
    .filter((e) => e.approval_status === "pending")
    .map((e) => examListRow(ctx.store, e, ctx.now));
  return ok(paginate(rows, ctx.req.query));
};

const duplicate = (ctx: Ctx): DemoReply => {
  const source = loadExam(ctx);
  requireStaff(ctx);
  requirePermission(ctx, "exams.create");
  const now = isoAt(ctx.now);
  const copy: DemoExam = {
    ...source,
    id: nextId(ctx.store, "exam"),
    title: `${source.title} (copy)`,
    exam_code: null,
    status: "draft",
    pre_archive_status: "draft",
    created_by: ctx.user.id,
    created_at: now,
    updated_at: now,
    approval_status: "not_submitted",
    submitted_by: null,
    submitted_at: null,
    reviewed_by: null,
    reviewed_at: null,
    rejection_note: "",
    approval_events: [],
  };
  const dept = ctx.store.departments.find((d) => d.id === copy.department_ids[0]);
  copy.exam_code = `KE-${dept?.abbreviation ?? "GEN"}-${String(copy.id * 7 + 100)}`;
  ctx.store.exams.push(copy);
  const sectionMap = new Map<number, number>();
  ctx.store.sections[copy.id] = (ctx.store.sections[source.id] ?? []).map((s) => {
    const id = nextId(ctx.store, "section");
    sectionMap.set(s.id, id);
    return { ...s, id, exam: copy.id };
  });
  ctx.store.questions[copy.id] = examQuestions(ctx.store, source.id).map((q) => ({
    ...q,
    id: nextId(ctx.store, "question"),
    exam: copy.id,
    section: q.section ? (sectionMap.get(q.section) ?? null) : null,
    attachments: (q.attachments ?? []).map((a) => ({ ...a, id: nextId(ctx.store, "attachment") })),
  }));
  ctx.store.pools[copy.id] = [];
  ctx.store.assignments[copy.id] = [];
  return created({
    message: "Exam duplicated successfully.",
    exam: examDetail(ctx.store, copy, ctx.now),
  });
};

const getReadiness = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  return ok(readiness(ctx.store, loadExam(ctx)));
};

const preview = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  const exam = loadExam(ctx);
  return ok({ ...examTake(ctx.store, exam, ctx.now), is_preview: true });
};

const analytics = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  requireStaff(ctx);
  const finished = ctx.store.sessions.filter(
    (s) => s.exam_id === exam.id && ["completed", "pending_review"].includes(s.status),
  );
  const questions = examQuestions(ctx.store, exam.id).map((q) => {
    const responses = finished.flatMap((s) => s.responses.filter((r) => r.question === q.id));
    const answered = responses.filter((r) => r.answer_text.trim());
    const correct = responses.filter((r) => r.is_correct || (r.points_awarded ?? 0) >= q.points);
    const spent = answered.reduce((sum, r) => sum + r.time_spent, 0);
    return {
      question_id: q.id,
      order: q.order,
      question_type: q.question_type,
      points: q.points,
      response_count: responses.length,
      correct_count: correct.length,
      correct_pct: responses.length
        ? Math.round((correct.length / responses.length) * 1000) / 10
        : 0,
      avg_time_spent: answered.length ? Math.round((spent / answered.length) * 10) / 10 : 0,
    };
  });
  return ok({ exam_id: exam.id, session_count: finished.length, questions });
};

// --- questions -------------------------------------------------------------------

const QUESTION_TYPES = ["multiple_choice", "true_false", "short_answer", "essay"] as const;

function normalizeOptions(raw: unknown): { text: string; image: string | null }[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((o) => {
    if (o && typeof o === "object") {
      const opt = o as { text?: unknown; image?: unknown };
      return {
        text: toStr(opt.text),
        image: typeof opt.image === "string" && opt.image ? opt.image : null,
      };
    }
    return { text: toStr(o), image: null };
  });
}

function applyQuestionFields(ctx: Ctx, question: Question, body: Record<string, unknown>): void {
  if ("question_text" in body) question.question_text = toStr(body.question_text);
  if (
    "question_type" in body &&
    (QUESTION_TYPES as readonly string[]).includes(toStr(body.question_type))
  ) {
    question.question_type = body.question_type as Question["question_type"];
  }
  if ("options" in body) question.options = normalizeOptions(body.options);
  if ("correct_answer" in body) question.correct_answer = toStr(body.correct_answer);
  if ("points" in body) question.points = Math.max(0, toInt(body.points, 1));
  if ("section" in body) {
    const id = body.section === null || body.section === "" ? null : toInt(body.section);
    question.section =
      id !== null && (ctx.store.sections[question.exam] ?? []).some((s) => s.id === id) ? id : null;
  }
  if ("pool" in body)
    question.pool = body.pool === null || body.pool === "" ? null : toInt(body.pool);
  if ("acceptable_answers" in body && Array.isArray(body.acceptable_answers)) {
    question.acceptable_answers = (body.acceptable_answers as unknown[])
      .map((v) => toStr(v))
      .filter(Boolean);
  }
  if ("case_sensitive" in body) question.case_sensitive = toBool(body.case_sensitive);
  if ("trim_whitespace" in body) question.trim_whitespace = toBool(body.trim_whitespace, true);
  if ("shuffle_options_override" in body) {
    question.shuffle_options_override =
      body.shuffle_options_override === null ? null : toBool(body.shuffle_options_override);
  }
  if (!question.question_text.trim()) invalid({ question_text: "This field may not be blank." });
  if (question.question_type === "multiple_choice") {
    const texts = (question.options ?? []).map(optionText);
    const filled = (question.options ?? []).filter((o) => o.text.trim() || o.image);
    if (filled.length < 2) invalid({ options: "Provide at least 2 answer choices." });
    if (question.correct_answer && !texts.includes(question.correct_answer)) {
      invalid({ correct_answer: "The correct answer must be one of the options." });
    }
  }
}

function loadQuestion(ctx: Ctx, exam: DemoExam): Question {
  const question = (ctx.store.questions[exam.id] ?? []).find((q) => q.id === Number(ctx.params[1]));
  if (!question) return notFound("Question not found.");
  return question;
}

const listQuestions = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  return ok(examQuestions(ctx.store, loadExam(ctx).id));
};

const createQuestion = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  const list = ctx.store.questions[exam.id] ?? [];
  ctx.store.questions[exam.id] = list;
  const question: Question = {
    id: nextId(ctx.store, "question"),
    exam: exam.id,
    question_text: "",
    question_type: "multiple_choice",
    options: [],
    correct_answer: "",
    points: 1,
    order: list.reduce((max, q) => Math.max(max, q.order), 0) + 1,
    section: null,
    pool: null,
    acceptable_answers: [],
    case_sensitive: false,
    trim_whitespace: true,
    shuffle_options_override: null,
    attachments: [],
  };
  const body = bodyObject(ctx.req);
  applyQuestionFields(ctx, question, body);
  if (typeof body.order === "number") question.order = body.order;
  list.push(question);
  touchExam(ctx, exam);
  return created(question);
};

const updateQuestion = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  const question = loadQuestion(ctx, exam);
  applyQuestionFields(ctx, question, bodyObject(ctx.req));
  touchExam(ctx, exam);
  return ok(question);
};

const deleteQuestion = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  const question = loadQuestion(ctx, exam);
  ctx.store.questions[exam.id] = (ctx.store.questions[exam.id] ?? [])
    .filter((q) => q.id !== question.id)
    .sort((a, b) => a.order - b.order)
    .map((q, i) => ({ ...q, order: i + 1 }));
  touchExam(ctx, exam);
  return noContent();
};

const reorderQuestions = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  const ids =
    (bodyObject(ctx.req).question_ids as unknown[] | undefined)?.map((v) => toInt(v)) ?? [];
  const list = ctx.store.questions[exam.id] ?? [];
  if (ids.length !== list.length || !ids.every((id) => list.some((q) => q.id === id))) {
    invalid({ question_ids: "Provide every question id of this exam exactly once." });
  }
  ids.forEach((id, index) => {
    const q = list.find((x) => x.id === id);
    if (q) q.order = index + 1;
  });
  touchExam(ctx, exam);
  return ok(examQuestions(ctx.store, exam.id));
};

const importQuestions = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  const body = bodyObject(ctx.req);
  const rows = Array.isArray(body.questions) ? (body.questions as Record<string, unknown>[]) : [];
  if (!rows.length) invalid({ questions: "Provide at least one question to import." });
  const drafts: Question[] = [];
  const list = ctx.store.questions[exam.id] ?? [];
  ctx.store.questions[exam.id] = list;
  let order = list.reduce((max, q) => Math.max(max, q.order), 0);
  rows.forEach((row, index) => {
    const draft: Question = {
      id: 0,
      exam: exam.id,
      question_text: "",
      question_type: "multiple_choice",
      options: [],
      correct_answer: "",
      points: 1,
      order: 0,
      section: null,
      pool: null,
      acceptable_answers: [],
      case_sensitive: false,
      trim_whitespace: true,
      shuffle_options_override: null,
      attachments: [],
    };
    try {
      applyQuestionFields(ctx, draft, row);
    } catch (error) {
      const first =
        error instanceof Error && "body" in error
          ? Object.values((error as { body: Record<string, unknown> }).body)[0]
          : "invalid";
      const text = Array.isArray(first) ? String(first[0]) : String(first);
      fail(400, `Row ${index + 1}: ${text}`);
    }
    drafts.push(draft);
  });
  if (toBool(body.dry_run)) return ok({ valid: true, count: drafts.length });
  for (const draft of drafts) {
    order += 1;
    draft.id = nextId(ctx.store, "question");
    draft.order = order;
    list.push(draft);
  }
  touchExam(ctx, exam);
  return created({ imported: drafts.length, questions: drafts });
};

const uploadAttachment = async (ctx: Ctx): Promise<DemoReply> => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  const question = loadQuestion(ctx, exam);
  const file = getFile(ctx.req);
  if (!file) invalid({ file: "No file was submitted." });
  const blob = file as Blob;
  const kind: QuestionAttachment["kind"] = blob.type.startsWith("audio/")
    ? "audio"
    : blob.type === "application/pdf"
      ? "pdf"
      : "image";
  const url = (await readFileAsDataUrl(blob)) ?? placeholderImageUrl("Uploaded file");
  const list = question.attachments ?? [];
  question.attachments = list;
  const attachment: QuestionAttachment = {
    id: nextId(ctx.store, "attachment"),
    kind,
    url,
    caption: toStr(ctx.req.form?.get("caption")),
    order: list.length + 1,
    created_at: isoAt(ctx.now),
  };
  list.push(attachment);
  return created(attachment);
};

const deleteAttachment = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  const question = loadQuestion(ctx, exam);
  question.attachments = (question.attachments ?? []).filter((a) => a.id !== Number(ctx.params[2]));
  return noContent();
};

const uploadOptionImage = async (ctx: Ctx): Promise<DemoReply> => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  const file = getFile(ctx.req);
  if (!file) invalid({ file: "No file was submitted." });
  const url = (await readFileAsDataUrl(file as Blob)) ?? placeholderImageUrl("Choice picture");
  return created({ url });
};

// --- sections / pools ------------------------------------------------------------

const listSections = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  const exam = loadExam(ctx);
  return ok([...(ctx.store.sections[exam.id] ?? [])].sort((a, b) => a.order - b.order));
};

const createSection = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  const body = bodyObject(ctx.req);
  const title = toStr(body.title).trim();
  if (!title) invalid({ title: "This field is required." });
  const list = ctx.store.sections[exam.id] ?? [];
  ctx.store.sections[exam.id] = list;
  const section: ExamSection = {
    id: nextId(ctx.store, "section"),
    exam: exam.id,
    title,
    instructions: toStr(body.instructions),
    order:
      "order" in body ? toInt(body.order) : list.reduce((max, s) => Math.max(max, s.order), 0) + 1,
    questions_per_page: toInt(body.questions_per_page, 1),
    created_at: isoAt(ctx.now),
  };
  list.push(section);
  return created(section);
};

const updateSection = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  const section = (ctx.store.sections[exam.id] ?? []).find((s) => s.id === Number(ctx.params[1]));
  if (!section) notFound("Section not found.");
  const target = section as ExamSection;
  const body = bodyObject(ctx.req);
  if ("title" in body) target.title = toStr(body.title).trim() || target.title;
  if ("instructions" in body) target.instructions = toStr(body.instructions);
  if ("order" in body) target.order = toInt(body.order, target.order);
  if ("questions_per_page" in body) target.questions_per_page = toInt(body.questions_per_page, 1);
  return ok(target);
};

const deleteSection = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  const id = Number(ctx.params[1]);
  ctx.store.sections[exam.id] = (ctx.store.sections[exam.id] ?? []).filter((s) => s.id !== id);
  for (const q of ctx.store.questions[exam.id] ?? []) if (q.section === id) q.section = null;
  return noContent();
};

const listPools = (ctx: Ctx): DemoReply => {
  requireStaff(ctx);
  const exam = loadExam(ctx);
  return ok(
    (ctx.store.pools[exam.id] ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      draw_count: p.draw_count,
      order: p.order,
      question_count: (ctx.store.questions[exam.id] ?? []).filter((q) => q.pool === p.id).length,
    })),
  );
};

const createPool = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  assertEditable(ctx, exam);
  const body = bodyObject(ctx.req);
  const name = toStr(body.name).trim();
  if (!name) invalid({ name: "This field is required." });
  const list = ctx.store.pools[exam.id] ?? [];
  ctx.store.pools[exam.id] = list;
  const pool = {
    id: nextId(ctx.store, "pool"),
    exam: exam.id,
    name,
    draw_count: Math.max(1, toInt(body.draw_count, 1)),
    order: list.length + 1,
  };
  list.push(pool);
  return created({ ...pool, question_count: 0 });
};

// --- roster ---------------------------------------------------------------------

function assignmentRow(
  ctx: Ctx,
  a: {
    id: number;
    user: number;
    status: string;
    extra_time_minutes: number;
    attempts_override: number | null;
  },
) {
  const user = userById(ctx.store, a.user);
  return {
    id: a.id,
    user: a.user,
    user_email: user?.email ?? "",
    user_name: user ? fullName(user) : "",
    status: a.status,
    extra_time_minutes: a.extra_time_minutes,
    attempts_override: a.attempts_override,
  };
}

const listAssignments = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  return ok((ctx.store.assignments[exam.id] ?? []).map((a) => assignmentRow(ctx, a)));
};

function upsertAssignment(
  ctx: Ctx,
  exam: DemoExam,
  user: DemoUser,
  extra: number,
): { row: ReturnType<typeof assignmentRow>; created: boolean } {
  const list = ctx.store.assignments[exam.id] ?? [];
  ctx.store.assignments[exam.id] = list;
  const existing = list.find((a) => a.user === user.id);
  if (existing) {
    existing.extra_time_minutes = extra;
    return { row: assignmentRow(ctx, existing), created: false };
  }
  const assignment = {
    id: nextId(ctx.store, "assignment"),
    exam: exam.id,
    user: user.id,
    status: "eligible",
    extra_time_minutes: extra,
    attempts_override: null,
  };
  list.push(assignment);
  return { row: assignmentRow(ctx, assignment), created: true };
}

const createAssignment = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  const body = bodyObject(ctx.req);
  const email = toStr(body.email).trim().toLowerCase();
  const user =
    "user_id" in body
      ? userById(ctx.store, toInt(body.user_id))
      : ctx.store.users.find(
          (u) => u.email.toLowerCase() === email || u.username.toLowerCase() === email,
        );
  if (!user) invalid({ email: "No examinee found with that email address." });
  const result = upsertAssignment(ctx, exam, user as DemoUser, toInt(body.extra_time_minutes, 0));
  return ok(result.row, result.created ? 201 : 200);
};

const importAssignments = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  assertCanModify(ctx, exam);
  const csv = toStr(bodyObject(ctx.req).csv);
  let createdCount = 0;
  let updated = 0;
  const skipped: string[] = [];
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const [index, line] of lines.entries()) {
    const [identifier, extra] = line.split(",").map((s) => s.trim());
    if (index === 0 && /email|username/i.test(identifier ?? "")) continue;
    const key = (identifier ?? "").toLowerCase();
    const user = ctx.store.users.find(
      (u) => u.email.toLowerCase() === key || u.username.toLowerCase() === key,
    );
    if (!user) {
      skipped.push(identifier ?? "");
      continue;
    }
    const result = upsertAssignment(ctx, exam, user, toInt(extra, 0));
    if (result.created) createdCount += 1;
    else updated += 1;
  }
  return created({ created: createdCount, updated, skipped });
};

const completedExaminees = (ctx: Ctx): DemoReply => {
  const exam = loadExam(ctx);
  requireStaff(ctx);
  const byUser = new Map<number, typeof ctx.store.sessions>();
  for (const s of ctx.store.sessions) {
    if (s.exam_id !== exam.id || !["completed", "pending_review"].includes(s.status)) continue;
    byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
  }
  const results: CompletedExaminee[] = [];
  for (const [userId, sessions] of byUser) {
    const user = userById(ctx.store, userId);
    if (!user) continue;
    const last = [...sessions].sort(
      (a, b) => Date.parse(b.submitted_at ?? "") - Date.parse(a.submitted_at ?? ""),
    )[0];
    const assignment = (ctx.store.assignments[exam.id] ?? []).find((a) => a.user === userId);
    results.push({
      user_id: userId,
      username: user.username,
      email: user.email,
      name: fullName(user),
      attempts_completed: sessions.length,
      last_completed_at: last?.submitted_at ?? null,
      last_score: last?.percentage_score ?? null,
      passed: last?.passed ?? null,
      on_roster: Boolean(assignment),
      roster_status: assignment?.status ?? null,
    });
  }
  results.sort((a, b) => a.name.localeCompare(b.name));
  const body: CompletedExamineesResponse = {
    exclusion_enforced: exam.exclude_completed_examinees && !exam.is_practice,
    count: results.length,
    results,
  };
  return ok(body);
};

export const examRoutes: Route[] = [
  route("GET", "/exams/", listExams),
  route("POST", "/exams/", createExam),
  route("GET", "/exams/mine/", mineExams),
  route("GET", "/exams/pending-review/", pendingReview),
  route("GET", "/exams/{n}/", getExam),
  route("PATCH", "/exams/{n}/", updateExam),
  route("PUT", "/exams/{n}/", updateExam),
  route("DELETE", "/exams/{n}/", deleteExam),
  route("POST", "/exams/{n}/publish/", publish),
  route("POST", "/exams/{n}/unpublish/", unpublish),
  route("POST", "/exams/{n}/archive/", archive),
  route("POST", "/exams/{n}/unarchive/", unarchive),
  route("POST", "/exams/{n}/submit/", submitForReview),
  route("POST", "/exams/{n}/approve/", approve),
  route("POST", "/exams/{n}/reject/", reject),
  route("POST", "/exams/{n}/duplicate/", duplicate),
  route("GET", "/exams/{n}/readiness/", getReadiness),
  route("GET", "/exams/{n}/preview/", preview),
  route("GET", "/exams/{n}/analytics/", analytics),
  route("GET", "/exams/{n}/questions/", listQuestions),
  route("POST", "/exams/{n}/questions/", createQuestion),
  route("POST", "/exams/{n}/questions/reorder/", reorderQuestions),
  route("POST", "/exams/{n}/questions/import/", importQuestions),
  route("PATCH", "/exams/{n}/questions/{n}/", updateQuestion),
  route("PUT", "/exams/{n}/questions/{n}/", updateQuestion),
  route("DELETE", "/exams/{n}/questions/{n}/", deleteQuestion),
  route("POST", "/exams/{n}/questions/{n}/attachments/", uploadAttachment),
  route("DELETE", "/exams/{n}/questions/{n}/attachments/{n}/", deleteAttachment),
  route("POST", "/exams/{n}/option-image/", uploadOptionImage),
  route("GET", "/exams/{n}/sections/", listSections),
  route("POST", "/exams/{n}/sections/", createSection),
  route("PATCH", "/exams/{n}/sections/{n}/", updateSection),
  route("DELETE", "/exams/{n}/sections/{n}/", deleteSection),
  route("GET", "/exams/{n}/pools/", listPools),
  route("POST", "/exams/{n}/pools/", createPool),
  route("GET", "/exams/{n}/assignments/", listAssignments),
  route("POST", "/exams/{n}/assignments/", createAssignment),
  route("POST", "/exams/{n}/assignments/import/", importAssignments),
  route("GET", "/exams/{n}/completed-examinees/", completedExaminees),
];
