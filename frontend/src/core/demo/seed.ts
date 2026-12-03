/**
 * Deterministic seed data for the demo: people, departments, 8 exams in
 * varied states, ~550 sessions (so the reports have real trends), live
 * sessions on the proctor grid, alerts and evidence snapshots.
 *
 * Everything is derived from fixed seeds and times relative to "now", so the
 * demo looks the same on every load.
 */
import type {
  AlertRow,
  Department,
  ExamCategory,
  ExamSection,
  Question,
  Role,
  SessionSnapshotRow,
} from "@/shared/types/api";
import { buildRoleAccess } from "./access";
import { chartAttachmentUrl, patternAttachmentUrl } from "./art";
import {
  type ExamContent,
  type QuestionDef,
  businessMath,
  dataStructures,
  logicNumeracy,
  mockExam,
  nursing,
  personality,
  psychology,
  scholarship,
} from "./content";
import { isoAt, needsManualGrading, scoreSession } from "./logic";
import { Rng, clamp, round1 } from "./prng";
import type {
  BehaviorEventType,
  DemoExam,
  DemoResponse,
  DemoSession,
  DemoStore,
  DemoUser,
} from "./store";

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

export const INSTITUTION = "Legacy College of Compostela";

/** Fixed ids other modules refer to. */
export const DEMO_ADMIN_ID = 1;
export const DEMO_STUDENT_ID = 2;

const FIRST_NAMES = [
  "Alyssa",
  "Brian",
  "Cheska",
  "Daniel",
  "Erika",
  "Francis",
  "Gwen",
  "Harold",
  "Isabel",
  "Jerome",
  "Katrina",
  "Lorenzo",
  "Mika",
  "Nathan",
  "Olivia",
  "Paolo",
  "Queenie",
  "Rafael",
  "Sofia",
  "Tristan",
  "Unica",
  "Vincent",
  "Wendy",
  "Xavier",
  "Yvonne",
  "Zack",
  "Andrea",
  "Bryan",
  "Clarisse",
  "Dennis",
  "Elaine",
  "Felix",
  "Gina",
  "Henry",
  "Ivy",
  "Joshua",
  "Kimberly",
  "Luis",
  "Maricel",
  "Nico",
  "Patricia",
  "Ramon",
  "Sheila",
  "Timothy",
  "Vanessa",
  "Warren",
  "Yna",
  "Zoe",
  "Angelo",
  "Bea",
  "Carlo",
  "Denise",
  "Edison",
  "Faith",
  "Gerald",
  "Hazel",
  "Ian",
  "Jasmine",
  "Kevin",
  "Lea",
];

const LAST_NAMES = [
  "Aquino",
  "Bautista",
  "Castillo",
  "Delos Santos",
  "Enriquez",
  "Flores",
  "Garcia",
  "Hernandez",
  "Ignacio",
  "Jimenez",
  "Lacson",
  "Mendoza",
  "Natividad",
  "Ocampo",
  "Pascual",
  "Quizon",
  "Ramirez",
  "Salazar",
  "Torres",
  "Uy",
  "Valdez",
  "Yap",
  "Zamora",
  "Abad",
  "Bernardo",
  "Cabrera",
  "Domingo",
  "Estrada",
  "Fernandez",
  "Gonzales",
  "Herrera",
  "Jacinto",
  "Katigbak",
  "Lopez",
  "Manalo",
  "Navarro",
  "Olivares",
  "Perez",
  "Rosales",
  "Soriano",
  "Tolentino",
  "Ubaldo",
  "Villareal",
  "Wong",
  "Ylagan",
  "Zafra",
  "Agustin",
  "Borja",
  "Cruz",
  "Dizon",
  "Evangelista",
  "Francisco",
  "Guevarra",
  "Hizon",
  "Isidro",
  "Javier",
  "Layug",
  "Magno",
];

interface ExamDef {
  title: string;
  description: string;
  instructions: string;
  code: string;
  dept: number[];
  category: number;
  duration: number;
  passing: number;
  attempts: number;
  monitoring: boolean;
  status: DemoExam["status"];
  approval: DemoExam["approval_status"];
  from: number | null;
  until: number | null;
  createdAgo: number;
  by: number;
  content: ExamContent;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  showCorrect: DemoExam["show_correct_answers"];
  maxTab: number | null;
  presentation: DemoExam["presentation_mode"];
  exclude?: boolean;
}

function examDefs(): ExamDef[] {
  return [
    {
      title: "Data Structures Midterm",
      description:
        "Midterm assessment for CS 201 covering arrays, linked lists, stacks, queues, trees and basic sorting.",
      instructions:
        "Closed book. Choose the single best answer for multiple choice items and keep short answers brief. You can flag a question and come back to it before you submit. Keep your face in the camera frame for the whole exam.",
      code: "KE-CCS-DS201",
      dept: [1],
      category: 3,
      duration: 45,
      passing: 60,
      attempts: 1,
      monitoring: true,
      status: "active",
      approval: "approved",
      from: -30 * DAY,
      until: 60 * DAY,
      createdAgo: 45 * DAY,
      by: 5,
      content: dataStructures,
      shuffleOptions: true,
      showCorrect: "after_release",
      maxTab: 3,
      presentation: "one_per_page",
    },
    {
      title: "Introduction to Psychology Quiz",
      description:
        "Short quiz on the major schools of thought, memory, conditioning and developmental stages.",
      instructions:
        "This is an unmonitored practice-weight quiz. You have two attempts; your best attempt is kept. Answer every item before you submit.",
      code: "KE-CAS-PSY101",
      dept: [4],
      category: 3,
      duration: 30,
      passing: 60,
      attempts: 2,
      monitoring: false,
      status: "active",
      approval: "approved",
      from: -20 * DAY,
      until: 45 * DAY,
      createdAgo: 26 * DAY,
      by: 3,
      content: psychology,
      showCorrect: "immediately",
      maxTab: null,
      presentation: "scroll_all",
    },
    {
      title: "Nursing Aptitude Screening",
      description:
        "Entrance screening for incoming nursing students: numeracy, reasoning, clinical judgement and communication.",
      instructions:
        "Work through the items in any order. Calculators are not allowed. This exam is proctored: keep your face visible and stay on this tab.",
      code: "KE-CON-APT26",
      dept: [2],
      category: 1,
      duration: 60,
      passing: 70,
      attempts: 1,
      monitoring: true,
      status: "active",
      approval: "approved",
      from: -25 * DAY,
      until: 30 * DAY,
      createdAgo: 24 * DAY,
      by: 3,
      content: nursing,
      shuffleOptions: true,
      showCorrect: "never",
      maxTab: 2,
      presentation: "one_per_page",
    },
    {
      title: "Computing Logic and Numeracy Test",
      description:
        "Reasoning and numeracy test for computing applicants. Includes pattern recognition, a data chart and one written response.",
      instructions:
        "Some questions include a picture or chart above the question text. The last item is a written response graded by an examiner.",
      code: "KE-CCS-LOG26",
      dept: [1],
      category: 1,
      duration: 50,
      passing: 65,
      attempts: 1,
      monitoring: true,
      status: "active",
      approval: "approved",
      from: 2 * DAY,
      until: 9 * DAY,
      createdAgo: 6 * DAY,
      by: DEMO_ADMIN_ID,
      content: logicNumeracy,
      showCorrect: "after_release",
      maxTab: 3,
      presentation: "section_per_page",
    },
    {
      title: "Guidance Personality Inventory",
      description:
        "Situational judgement items used in guidance interviews to understand how students approach teamwork and stress.",
      instructions:
        "There are no trick questions. Choose the response closest to what you would really do.",
      code: "KE-GO-PERS1",
      dept: [1, 2],
      category: 2,
      duration: 30,
      passing: 50,
      attempts: 1,
      monitoring: true,
      status: "draft",
      approval: "pending",
      from: 14 * DAY,
      until: 28 * DAY,
      createdAgo: 3 * DAY,
      by: 5,
      content: personality,
      showCorrect: "never",
      maxTab: 3,
      presentation: "one_per_page",
    },
    {
      title: "Scholarship Qualifier",
      description: "Draft qualifier for the academic scholarship program. Still being written.",
      instructions: "",
      code: "KE-CBA-SCH26",
      dept: [3],
      category: 3,
      duration: 40,
      passing: 75,
      attempts: 1,
      monitoring: true,
      status: "draft",
      approval: "not_submitted",
      from: null,
      until: null,
      createdAgo: 2 * HOUR,
      by: DEMO_ADMIN_ID,
      content: scholarship,
      showCorrect: "after_release",
      maxTab: 3,
      presentation: "one_per_page",
    },
    {
      title: "Previous Year Mock Exam",
      description: "Last year's general mock exam, kept for reference and item analysis.",
      instructions: "General knowledge and computer literacy. Choose the best answer.",
      code: "KE-CCS-MOCK25",
      dept: [1],
      category: 3,
      duration: 40,
      passing: 60,
      attempts: 1,
      monitoring: true,
      status: "archived",
      approval: "approved",
      from: -520 * DAY,
      until: -490 * DAY,
      createdAgo: 540 * DAY,
      by: 5,
      content: mockExam,
      showCorrect: "immediately",
      maxTab: 3,
      presentation: "one_per_page",
    },
    {
      title: "Business Mathematics Pre-test",
      description: "Pre-test on percentages, interest, ratios and simple profit computations.",
      instructions: "Show your reasoning on scratch paper. Calculators are not allowed.",
      code: "KE-CBA-BM101",
      dept: [3],
      category: 3,
      duration: 40,
      passing: 60,
      attempts: 1,
      monitoring: true,
      status: "archived",
      approval: "approved",
      from: -250 * DAY,
      until: -220 * DAY,
      createdAgo: 270 * DAY,
      by: 6,
      content: businessMath,
      showCorrect: "after_release",
      maxTab: 3,
      presentation: "one_per_page",
    },
  ];
}

const ALERT_MESSAGES: Record<BehaviorEventType, string> = {
  looking_away: "Looked away from the screen for an extended period",
  no_face: "Face not detected in frame",
  bad_posture: "Posture outside the guide area",
  leaving_seat: "Examinee left the camera view",
  identity_mismatch: "Identity match below threshold - face differs from enrolled reference",
  suspicious_pattern: "Repeated off-screen glances detected",
};

const ALERT_SEVERITY: Record<BehaviorEventType, AlertRow["severity"][]> = {
  looking_away: ["low", "medium", "medium"],
  no_face: ["medium", "high"],
  bad_posture: ["low", "low", "medium"],
  leaving_seat: ["medium", "high"],
  identity_mismatch: ["high"],
  suspicious_pattern: ["medium", "high"],
};

const EVENT_WEIGHTS: [BehaviorEventType, number][] = [
  ["looking_away", 45],
  ["no_face", 18],
  ["bad_posture", 15],
  ["suspicious_pattern", 10],
  ["leaving_seat", 6],
  ["identity_mismatch", 6],
];

export function alertMessageFor(type: string): string {
  return ALERT_MESSAGES[type as BehaviorEventType] ?? "Monitoring alert";
}

export function severityFor(type: BehaviorEventType, rng: Rng): AlertRow["severity"] {
  return rng.pick(ALERT_SEVERITY[type]);
}

function weightedEvent(rng: Rng): BehaviorEventType {
  const total = EVENT_WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
  let roll = rng.next() * total;
  for (const [type, weight] of EVENT_WEIGHTS) {
    roll -= weight;
    if (roll <= 0) return type;
  }
  return "looking_away";
}

function buildUsers(now: number, rng: Rng): DemoUser[] {
  const users: DemoUser[] = [];
  const mk = (
    id: number,
    username: string,
    first: string,
    last: string,
    role: Role,
    extra: Partial<DemoUser> = {},
  ): DemoUser => ({
    id,
    username,
    email: `${username}@legacy.example.edu`,
    first_name: first,
    last_name: last,
    role,
    avatar_url: null,
    email_verified: true,
    phone: "",
    institution: INSTITUTION,
    student_id: "",
    is_active: true,
    last_seen_at: isoAt(now - rng.int(5, 600) * MIN),
    created_at: isoAt(now - rng.int(120, 420) * DAY),
    updated_at: isoAt(now - rng.int(1, 40) * DAY),
    ...extra,
  });

  users.push(
    mk(DEMO_ADMIN_ID, "admin", "Elena", "Reyes", "ADMIN", {
      phone: "0917 555 0142",
      last_seen_at: isoAt(now - 2 * MIN),
    }),
    mk(DEMO_STUDENT_ID, "student", "Camille", "Navarro", "STUDENT", {
      student_id: "2023-0142",
      phone: "0928 555 0187",
      last_seen_at: isoAt(now - MIN),
    }),
    mk(3, "m.dizon", "Marisol", "Dizon", "GUIDANCE_STAFF", { phone: "0917 555 0119" }),
    mk(4, "a.villanueva", "Antonio", "Villanueva", "PROGRAM_HEAD"),
    mk(5, "r.santos", "Rowena", "Santos", "FACULTY"),
    mk(6, "e.lim", "Edgar", "Lim", "FACULTY"),
    mk(7, "n.bautista", "Noel", "Bautista", "PROCTOR"),
    mk(8, "k.alvarez", "Kristine", "Alvarez", "PROCTOR"),
  );

  const named: [string, string][] = [
    ["Ana", "Reyes"],
    ["Ben", "Cruz"],
    ["Carla", "Dizon"],
    ["Dino", "Lim"],
    ["Ella", "Tan"],
    ["Faye", "Ong"],
    ["Gabriel", "Ramos"],
    ["Hannah", "Uy"],
  ];
  const taken = new Set<string>(["camille.navarro"]);
  let id = 9;
  const addStudent = (first: string, last: string) => {
    const base = `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, "");
    let username = base;
    let n = 2;
    while (taken.has(username)) username = `${base}${n++}`;
    taken.add(username);
    const year = rng.pick([2021, 2022, 2023, 2024, 2025]);
    users.push(
      mk(id, username, first, last, "STUDENT", {
        student_id: `${year}-${String(rng.int(100, 9999)).padStart(4, "0")}`,
        email_verified: rng.chance(0.92),
        phone: rng.chance(0.4) ? `09${rng.int(10, 99)} 555 ${rng.int(1000, 9999)}` : "",
        last_seen_at: rng.chance(0.85) ? isoAt(now - rng.int(10, 14 * 24 * 60) * MIN) : null,
      }),
    );
    id += 1;
  };
  for (const [first, last] of named) addStudent(first, last);
  while (users.length < 158) {
    addStudent(rng.pick(FIRST_NAMES), rng.pick(LAST_NAMES));
  }
  // A few deactivated accounts so the Users screen has something to show.
  for (const index of [60, 97, 131, 149]) {
    const u = users[index];
    if (u) u.is_active = false;
  }
  return users;
}

function buildDepartments(now: number): Department[] {
  const base = isoAt(now - 300 * DAY);
  const row = (id: number, name: string, abbreviation: string, is_active = true): Department => ({
    id,
    name,
    abbreviation,
    is_active,
    sort_order: id,
    created_at: base,
    updated_at: base,
  });
  return [
    row(1, "College of Computer Studies", "CCS"),
    row(2, "College of Nursing", "CON"),
    row(3, "College of Business Administration", "CBA"),
    row(4, "College of Arts and Sciences", "CAS"),
    row(5, "College of Education", "CED", false),
  ];
}

function buildCategories(now: number): ExamCategory[] {
  const base = isoAt(now - 300 * DAY);
  const row = (id: number, name: string, slug: string, description: string): ExamCategory => ({
    id,
    name,
    slug,
    description,
    is_active: true,
    sort_order: id,
    created_at: base,
    updated_at: base,
  });
  return [
    row(1, "Aptitude", "aptitude", "Reasoning, numeracy and entrance screening."),
    row(2, "Personality", "personality", "Situational judgement and guidance inventories."),
    row(3, "Academic achievement", "academic-achievement", "Course-based quizzes and exams."),
    row(4, "Behavioral", "behavioral", "Character and conduct assessments."),
  ];
}

function buildExam(def: ExamDef, id: number, now: number): DemoExam {
  const created = isoAt(now - def.createdAgo);
  return {
    id,
    title: def.title,
    description: def.description,
    instructions: def.instructions,
    exam_code: def.code,
    department_ids: def.dept,
    category_id: def.category,
    duration_minutes: def.duration,
    passing_score: def.passing,
    status: def.status,
    pre_archive_status: "active",
    available_from: def.from === null ? null : isoAt(now + def.from),
    available_until: def.until === null ? null : isoAt(now + def.until),
    max_attempts: def.attempts,
    monitoring_enabled: def.monitoring,
    shuffle_questions: def.shuffleQuestions ?? false,
    shuffle_options: def.shuffleOptions ?? false,
    disable_copy_paste: def.monitoring,
    unanswered_counts_as_wrong: true,
    requires_assignment: false,
    exclude_completed_examinees: def.exclude ?? false,
    results_release_at: null,
    show_correct_answers: def.showCorrect,
    is_practice: false,
    presentation_mode: def.presentation,
    max_tab_switches: def.maxTab,
    created_by: def.by,
    created_at: created,
    updated_at: created,
    approval_status: def.approval,
    submitted_by: def.approval === "not_submitted" ? null : def.by,
    submitted_at: def.approval === "not_submitted" ? null : isoAt(now - def.createdAgo + 2 * HOUR),
    reviewed_by: def.approval === "approved" ? 4 : null,
    reviewed_at: def.approval === "approved" ? isoAt(now - def.createdAgo + DAY) : null,
    rejection_note: "",
    approval_events:
      def.approval === "not_submitted"
        ? []
        : [
            {
              id: id * 10 + 1,
              action: "submit",
              note: "",
              actor: def.by,
              actor_name: "",
              created_at: isoAt(now - def.createdAgo + 2 * HOUR),
            },
            ...(def.approval === "approved"
              ? [
                  {
                    id: id * 10 + 2,
                    action: "approve" as const,
                    note: "Approved for the term schedule.",
                    actor: 4,
                    actor_name: "Antonio Villanueva",
                    created_at: isoAt(now - def.createdAgo + DAY),
                  },
                ]
              : []),
          ],
  };
}

function attachmentFor(kind: "pattern" | "chart", id: number, now: number) {
  return {
    id,
    kind: "image" as const,
    url: kind === "pattern" ? patternAttachmentUrl() : chartAttachmentUrl(),
    caption: kind === "pattern" ? "Shape pattern" : "Monthly sales chart",
    order: 1,
    created_at: isoAt(now - 6 * DAY),
  };
}

function buildQuestions(store: DemoStore, examId: number, content: ExamContent, now: number): void {
  const sections: ExamSection[] = (content.sections ?? []).map((s, i) => ({
    id: ++store.seq.section,
    exam: examId,
    title: s.title,
    instructions: s.instructions ?? "",
    order: i + 1,
    questions_per_page: 1,
    created_at: isoAt(now - 40 * DAY),
  }));
  store.sections[examId] = sections;

  const questions: Question[] = content.questions.map((def: QuestionDef, index) => {
    const base = {
      id: ++store.seq.question,
      exam: examId,
      question_text: def.q,
      points: def.p ?? 1,
      order: index + 1,
      section: def.sec !== undefined ? (sections[def.sec]?.id ?? null) : null,
      pool: null,
      acceptable_answers: [] as string[],
      case_sensitive: false,
      trim_whitespace: true,
      shuffle_options_override: null,
      attachments: [] as ReturnType<typeof attachmentFor>[],
    };
    if (def.t === "mc") {
      return {
        ...base,
        question_type: "multiple_choice" as const,
        options: def.o.map((text) => ({ text, image: null })),
        correct_answer: def.o[def.a] ?? "",
        attachments: def.att ? [attachmentFor(def.att, ++store.seq.attachment, now)] : [],
      };
    }
    if (def.t === "tf") {
      return {
        ...base,
        question_type: "true_false" as const,
        options: [],
        correct_answer: def.a ? "true" : "false",
      };
    }
    if (def.t === "sa") {
      return {
        ...base,
        question_type: "short_answer" as const,
        options: [],
        correct_answer: def.a,
        acceptable_answers: def.alt ?? [],
      };
    }
    return {
      ...base,
      question_type: "essay" as const,
      options: [],
      correct_answer: def.a,
    };
  });
  store.questions[examId] = questions;
}

const ESSAY_SAMPLE =
  "I would first state the goal clearly, then list the smaller tasks needed to reach it and put them in order. For a group project, I would divide the report into sections, assign each member one, and check progress every few days.";

function genAnswer(q: Question, theta: number, rng: Rng): string {
  if (rng.chance(0.03)) return "";
  if (q.question_type === "multiple_choice") {
    const texts = (q.options ?? []).map((o) => o.text);
    if (rng.chance(theta)) return q.correct_answer ?? "";
    const wrong = texts.filter((t) => t !== q.correct_answer);
    return wrong.length ? rng.pick(wrong) : "";
  }
  if (q.question_type === "true_false") {
    const correct = (q.correct_answer ?? "true").toLowerCase() === "true";
    const answer = rng.chance(theta) ? correct : !correct;
    return answer ? "True" : "False";
  }
  if (q.question_type === "short_answer") {
    if (rng.chance(clamp(theta - 0.1, 0.1, 0.95))) return q.correct_answer ?? "";
    if (rng.chance(0.3)) return (q.correct_answer ?? "").slice(0, -2);
    return "";
  }
  return rng.chance(0.7) ? ESSAY_SAMPLE : "";
}

interface SessionDraft {
  user: number;
  exam: DemoExam;
  startedMs: number;
  theta: number;
  kind: "completed" | "terminated" | "expired";
  flagged: boolean;
  seat?: string | null;
}

function nextResponseIdFactory(store: DemoStore) {
  return () => ++store.seq.response;
}

function buildHistorySession(
  store: DemoStore,
  draft: SessionDraft,
  rng: Rng,
  now: number,
): DemoSession {
  const { exam } = draft;
  const questions = store.questions[exam.id] ?? [];
  const total = exam.duration_minutes * 60;
  const usedFraction =
    draft.kind === "completed"
      ? rng.float(0.5, 0.95)
      : draft.kind === "terminated"
        ? rng.float(0.2, 0.6)
        : 1;
  const durationMs = Math.round(total * usedFraction * 1000);
  let started = draft.startedMs;
  while (started + durationMs > now - 40 * MIN) started -= DAY;
  const submitted = started + durationMs;

  const session: DemoSession = {
    id: rng.uuid(),
    user_id: draft.user,
    exam_id: exam.id,
    status: draft.kind,
    started_at: isoAt(started),
    exam_started_at: isoAt(started + rng.int(1, 4) * MIN),
    submitted_at: isoAt(submitted),
    deadline_at: null,
    time_remaining: draft.kind === "completed" ? Math.round(total * (1 - usedFraction)) : 0,
    paused_at: null,
    pause_reason: "",
    accommodation_extra_minutes: 0,
    question_order: questions.map((q) => q.id),
    option_order: {},
    responses: [],
    total_score: null,
    percentage_score: null,
    passed: null,
    seat_label: draft.seat ?? null,
    ebi_average: null,
    ebi_sample_count: 0,
    events: {},
    session_logs: [],
  };

  const answerCount =
    draft.kind === "completed"
      ? questions.length
      : Math.max(
          1,
          Math.round(
            questions.length *
              (draft.kind === "terminated" ? rng.float(0.25, 0.6) : rng.float(0.6, 0.9)),
          ),
        );
  for (const q of questions.slice(0, answerCount)) {
    session.responses.push({
      id: ++store.seq.response,
      question: q.id,
      answer_text: genAnswer(q, draft.theta, rng),
      time_spent: rng.int(15, 95),
      is_correct: false,
      flagged_for_review: false,
      points_awarded: null,
      grader_comment: "",
    });
  }

  if (draft.kind === "completed") {
    const nextId = nextResponseIdFactory(store);
    scoreSession(store, session, exam, nextId);
    if (needsManualGrading(session)) {
      const recent = now - submitted < 5 * DAY;
      if (recent) {
        session.status = "pending_review";
      } else {
        for (const r of session.responses) {
          if (r.flagged_for_review && r.points_awarded === null) {
            const q = questions.find((x) => x.id === r.question);
            const full = rng.chance(0.55);
            r.points_awarded = full ? (q?.points ?? 1) : 0;
            r.is_correct = full;
            r.grader_comment = full ? "Accepted." : "Not enough detail.";
          }
        }
        scoreSession(store, session, exam, nextId);
      }
    }
  }

  const flagged = draft.flagged;
  session.ebi_average =
    draft.kind === "expired"
      ? null
      : round1(clamp(rng.gauss(flagged ? 72 : 88, flagged ? 7 : 5), 38, 99));
  session.ebi_sample_count =
    session.ebi_average === null ? 0 : Math.round(total * usedFraction * 0.9);

  const eventTotal = flagged ? rng.int(8, 32) : rng.int(0, 6);
  for (let i = 0; i < eventTotal; i += 1) {
    const type = weightedEvent(rng);
    session.events[type] = (session.events[type] ?? 0) + 1;
  }
  if (rng.chance(0.2)) {
    session.session_logs.push({
      event_type: "tab_hidden",
      details: { count: 1, max: exam.max_tab_switches },
      created_at: isoAt(started + 10 * MIN),
    });
  }
  return session;
}

function addAlerts(
  store: DemoStore,
  session: DemoSession,
  count: number,
  rng: Rng,
  now: number,
  opts: { forceUnresolved?: boolean; types?: BehaviorEventType[]; resolvedAll?: boolean } = {},
): void {
  const started = Date.parse(session.started_at);
  const end = session.submitted_at ? Date.parse(session.submitted_at) : now;
  const examTitle = store.exams.find((e) => e.id === session.exam_id)?.title ?? "";
  const user = store.users.find((u) => u.id === session.user_id);
  const old = now - end > 10 * DAY;
  for (let i = 0; i < count; i += 1) {
    const type = opts.types?.[i] ?? weightedEvent(rng);
    const at = started + Math.round(rng.float(0.15, 0.95) * Math.max(end - started, MIN));
    store.alerts.push({
      id: rng.uuid(),
      session: session.id,
      session_user: user?.username ?? "",
      exam_title: examTitle,
      alert_type: type,
      severity: severityFor(type, rng),
      message: ALERT_MESSAGES[type],
      metric_pct: Math.round(rng.float(22, 68)),
      resolved: opts.resolvedAll ? true : opts.forceUnresolved ? false : old || rng.chance(0.55),
      created_at: isoAt(Math.min(at, now - MIN)),
    });
  }
}

export function snapshotRow(
  store: DemoStore,
  session: DemoSession,
  kind: "warning" | "termination",
  atMs: number,
  alert: AlertRow | null,
  label: string,
): SessionSnapshotRow {
  const user = store.users.find((u) => u.id === session.user_id);
  const exam = store.exams.find((e) => e.id === session.exam_id);
  const id = `snap-${++store.seq.snapshot}-${session.id.slice(0, 8)}`;
  return {
    id,
    session: session.id,
    user: session.user_id,
    student: user ? `${user.first_name} ${user.last_name}`.trim() : "",
    exam: session.exam_id,
    exam_title: exam?.title ?? "",
    kind,
    alert: alert?.id ?? null,
    alert_type: alert?.alert_type ?? null,
    alert_severity: alert?.severity ?? null,
    alert_message: alert?.message ?? null,
    session_log: null,
    label,
    flags: alert ? [alert.alert_type] : [],
    width: 480,
    height: 360,
    captured_at: isoAt(atMs),
    image_url: `/api/monitoring/snapshots/${id}/image/`,
  };
}

/** Weekday-weighted, recency-skewed moment in [now - maxAgo, now - minAgo]. */
function pickMoment(rng: Rng, now: number, minAgo: number, maxAgo: number, skew: number): number {
  for (let tries = 0; tries < 40; tries += 1) {
    const u = rng.next() ** skew;
    const ago = minAgo + u * (maxAgo - minAgo);
    const hour = rng.int(1, 9);
    const day = new Date(now - ago);
    day.setUTCHours(hour, rng.int(0, 59), rng.int(0, 59), 0);
    const dow = day.getUTCDay();
    if ((dow === 0 || dow === 6) && !rng.chance(0.2)) continue;
    return day.getTime();
  }
  return now - maxAgo / 2;
}

export function buildSeed(now = Date.now()): DemoStore {
  const rng = new Rng("knowing-eye-demo-v1");
  const users = buildUsers(now, rng);
  const store: DemoStore = {
    now0: now,
    users,
    departments: buildDepartments(now),
    categories: buildCategories(now),
    exams: [],
    questions: {},
    sections: {},
    pools: {},
    assignments: {},
    sessions: [],
    alerts: [],
    snapshots: [],
    roleAccess: buildRoleAccess(),
    userOverrides: {},
    seq: {
      exam: 0,
      question: 0,
      section: 0,
      pool: 0,
      assignment: 0,
      attachment: 0,
      response: 0,
      user: users.length + 100,
      department: 5,
      category: 4,
      alert: 0,
      event: 0,
      snapshot: 0,
    },
  };

  // --- exams ------------------------------------------------------------
  for (const def of examDefs()) {
    const exam = buildExam(def, ++store.seq.exam, now);
    store.exams.push(exam);
    buildQuestions(store, exam.id, def.content, now);
    store.pools[exam.id] = [];
    store.assignments[exam.id] = [];
  }
  const exam = (id: number) => store.exams.find((e) => e.id === id) as DemoExam;

  // --- history ----------------------------------------------------------
  const students = users.filter((u) => u.role === "STUDENT");
  const liveUserIds = new Set([9, 10, 11, 12, 13, 14, 15, 16]);
  const pool = students.filter((u) => u.id !== DEMO_STUDENT_ID && u.is_active);

  interface Plan {
    examId: number;
    count: number;
    minAgo: number;
    maxAgo: number;
    skew: number;
    theta: number;
    secondAttempts?: number;
  }
  const plans: Plan[] = [
    { examId: 1, count: 128, minAgo: 0.4 * DAY, maxAgo: 29.5 * DAY, skew: 1.35, theta: 0.74 },
    {
      examId: 2,
      count: 118,
      minAgo: 0.4 * DAY,
      maxAgo: 19.5 * DAY,
      skew: 1.3,
      theta: 0.8,
      secondAttempts: 22,
    },
    { examId: 3, count: 112, minAgo: 0.4 * DAY, maxAgo: 24.5 * DAY, skew: 1.3, theta: 0.68 },
    { examId: 7, count: 92, minAgo: 492 * DAY, maxAgo: 518 * DAY, skew: 1, theta: 0.63 },
    { examId: 8, count: 74, minAgo: 222 * DAY, maxAgo: 248 * DAY, skew: 1, theta: 0.7 },
  ];

  for (const plan of plans) {
    const ex = exam(plan.examId);
    const eligible = rng
      .shuffle(pool)
      .filter((u) => !(liveUserIds.has(u.id) && (plan.examId === 1 || plan.examId === 3)))
      .slice(0, plan.count);
    eligible.forEach((user, index) => {
      const roll = rng.next();
      const kind: SessionDraft["kind"] =
        roll < 0.03 ? "terminated" : roll < 0.045 ? "expired" : "completed";
      const flagged = kind === "terminated" || rng.chance(0.2);
      const theta = clamp(rng.gauss(plan.theta, 0.13), 0.25, 0.98);
      const session = buildHistorySession(
        store,
        {
          user: user.id,
          exam: ex,
          startedMs: pickMoment(rng, now, plan.minAgo, plan.maxAgo, plan.skew),
          theta,
          kind,
          flagged,
          seat: rng.chance(0.35) ? `${rng.pick(["A", "B", "C", "D"])}${rng.int(1, 18)}` : null,
        },
        rng,
        now,
      );
      store.sessions.push(session);
      if (flagged) {
        const count = kind === "terminated" ? rng.int(3, 6) : rng.int(1, 5);
        addAlerts(store, session, count, rng, now, {
          types:
            kind === "terminated" ? ["looking_away", "suspicious_pattern", "no_face"] : undefined,
          forceUnresolved: Date.now() - Date.parse(session.started_at) < 3 * DAY && index % 3 === 0,
        });
      }
      if (kind === "terminated" && now - Date.parse(session.started_at) < 40 * DAY) {
        const submittedMs = Date.parse(session.submitted_at ?? session.started_at);
        const alerts = store.alerts.filter((a) => a.session === session.id);
        store.snapshots.push(
          snapshotRow(
            store,
            session,
            "termination",
            submittedMs - 6_000,
            alerts.at(-1) ?? null,
            "Last frames before termination",
          ),
          snapshotRow(
            store,
            session,
            "termination",
            submittedMs - 1_000,
            alerts.at(-1) ?? null,
            "Last frames before termination",
          ),
        );
      }
    });
    if (plan.secondAttempts) {
      for (const user of eligible.slice(0, plan.secondAttempts)) {
        const theta = clamp(rng.gauss(plan.theta + 0.06, 0.1), 0.3, 0.99);
        store.sessions.push(
          buildHistorySession(
            store,
            {
              user: user.id,
              exam: ex,
              startedMs: pickMoment(rng, now, plan.minAgo, plan.maxAgo * 0.6, plan.skew),
              theta,
              kind: "completed",
              flagged: false,
            },
            rng,
            now,
          ),
        );
      }
    }
  }

  // The demo examinee's own history.
  const own: [number, number, number][] = [
    [2, 0.88, 9 * DAY],
    [7, 0.56, 505 * DAY],
  ];
  for (const [examId, theta, ago] of own) {
    store.sessions.push(
      buildHistorySession(
        store,
        {
          user: DEMO_STUDENT_ID,
          exam: exam(examId),
          startedMs: now - ago,
          theta,
          kind: "completed",
          flagged: false,
          seat: null,
        },
        new Rng(`own-${examId}`),
        now,
      ),
    );
  }

  // --- live sessions on the proctor grid ---------------------------------
  interface LiveSpec {
    user: number;
    examId: number;
    startedMinAgo: number;
    baseEbi: number;
    seat: string;
    paused?: { minAgo: number; reason: string };
    alertTypes?: BehaviorEventType[];
    events: Partial<Record<BehaviorEventType, number>>;
  }
  const liveSpecs: LiveSpec[] = [
    { user: 9, examId: 1, startedMinAgo: 11, baseEbi: 92, seat: "A4", events: { looking_away: 1 } },
    {
      user: 10,
      examId: 1,
      startedMinAgo: 19,
      baseEbi: 87,
      seat: "A5",
      events: { looking_away: 3, bad_posture: 1 },
    },
    {
      user: 11,
      examId: 1,
      startedMinAgo: 26,
      baseEbi: 71,
      seat: "B2",
      alertTypes: ["looking_away", "looking_away", "no_face"],
      events: { looking_away: 9, no_face: 3, bad_posture: 2 },
    },
    {
      user: 12,
      examId: 1,
      startedMinAgo: 22,
      baseEbi: 84,
      seat: "B3",
      paused: { minAgo: 4, reason: "Technical check - please wait for the proctor." },
      events: { looking_away: 2 },
    },
    { user: 13, examId: 3, startedMinAgo: 14, baseEbi: 90, seat: "C1", events: { bad_posture: 1 } },
    {
      user: 14,
      examId: 3,
      startedMinAgo: 33,
      baseEbi: 62,
      seat: "C2",
      alertTypes: ["identity_mismatch", "looking_away", "suspicious_pattern"],
      events: { identity_mismatch: 2, looking_away: 7, suspicious_pattern: 3 },
    },
    { user: 15, examId: 3, startedMinAgo: 8, baseEbi: 88, seat: "C3", events: {} },
    { user: 16, examId: 1, startedMinAgo: 5, baseEbi: 82, seat: "B6", events: { looking_away: 1 } },
  ];
  liveSpecs.forEach((spec, index) => {
    const ex = exam(spec.examId);
    const questions = store.questions[ex.id] ?? [];
    const total = ex.duration_minutes * 60;
    const elapsed = spec.startedMinAgo * 60;
    const srng = new Rng(`live-${spec.user}`);
    const paused = spec.paused;
    const session: DemoSession = {
      id: srng.uuid(),
      user_id: spec.user,
      exam_id: ex.id,
      status: paused ? "paused" : "in_progress",
      started_at: isoAt(now - spec.startedMinAgo * MIN),
      exam_started_at: isoAt(now - spec.startedMinAgo * MIN + MIN),
      submitted_at: null,
      deadline_at: isoAt(now + (total - elapsed) * 1000),
      time_remaining: paused ? total - (spec.startedMinAgo - paused.minAgo) * 60 : total - elapsed,
      paused_at: paused ? isoAt(now - paused.minAgo * MIN) : null,
      pause_reason: paused?.reason ?? "",
      accommodation_extra_minutes: 0,
      question_order: questions.map((q) => q.id),
      option_order: {},
      responses: [],
      total_score: null,
      percentage_score: null,
      passed: null,
      seat_label: spec.seat,
      ebi_average: spec.baseEbi,
      ebi_sample_count: elapsed,
      events: spec.events,
      session_logs: [],
      live: {
        baseEbi: spec.baseEbi,
        seed: 100 + index,
        loop: true,
        elapsedAtLoad: paused ? elapsed - paused.minAgo * 60 : elapsed,
        loadedAt: now,
        extraEvents: 0,
      },
    };
    const answered = Math.min(
      questions.length,
      Math.round((elapsed / total) * questions.length * 1.6),
    );
    for (const q of questions.slice(0, answered)) {
      const response: DemoResponse = {
        id: ++store.seq.response,
        question: q.id,
        answer_text: genAnswer(q, 0.75, srng),
        time_spent: srng.int(20, 80),
        is_correct: false,
        flagged_for_review: false,
        points_awarded: null,
        grader_comment: "",
      };
      session.responses.push(response);
    }
    store.sessions.push(session);
    if (spec.alertTypes) {
      addAlerts(store, session, spec.alertTypes.length, srng, now, {
        types: spec.alertTypes,
        forceUnresolved: true,
      });
      const alerts = store.alerts.filter((a) => a.session === session.id);
      alerts.forEach((alert, i) => {
        alert.created_at = isoAt(now - (6 - i * 2) * MIN);
      });
      const first = alerts[0] ?? null;
      store.snapshots.push(
        snapshotRow(
          store,
          session,
          "warning",
          now - 5 * MIN,
          first,
          first ? alertMessageFor(first.alert_type) : "Warning frame",
        ),
        snapshotRow(
          store,
          session,
          "warning",
          now - 2 * MIN,
          alerts.at(-1) ?? null,
          alertMessageFor(alerts.at(-1)?.alert_type ?? ""),
        ),
      );
    }
  });

  // A handful of unresolved alerts on recent, finished sessions so the bell and
  // the dashboard have a believable backlog.
  const recentFlagged = store.sessions
    .filter((s) => s.status === "completed" && now - Date.parse(s.started_at) < 4 * DAY)
    .filter((s) => store.alerts.some((a) => a.session === s.id))
    .slice(0, 6);
  for (const s of recentFlagged) {
    const last = store.alerts.filter((a) => a.session === s.id).at(-1);
    if (last) last.resolved = false;
  }

  store.alerts.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  store.seq.alert = store.alerts.length;
  return store;
}
