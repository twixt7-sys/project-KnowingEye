import type {
  AlertRow,
  Department,
  ExamApprovalEvent,
  ExamCategory,
  ExamSection,
  ExamSession,
  ProfileUser,
  Question,
  Role,
  SessionSnapshotRow,
} from "@/shared/types/api";

/** Behaviour event kinds the monitoring pipeline emits (backend `BehaviorLog.EventType`). */
export type BehaviorEventType =
  | "no_face"
  | "looking_away"
  | "bad_posture"
  | "leaving_seat"
  | "identity_mismatch"
  | "suspicious_pattern";

export const BEHAVIOR_EVENT_TYPES: BehaviorEventType[] = [
  "looking_away",
  "no_face",
  "bad_posture",
  "leaving_seat",
  "identity_mismatch",
  "suspicious_pattern",
];

export type DemoUser = ProfileUser;

/** An exam row as stored; the API shapes (list / detail / take) are derived from it. */
export interface DemoExam {
  id: number;
  title: string;
  description: string;
  instructions: string;
  exam_code: string | null;
  department_ids: number[];
  category_id: number | null;
  duration_minutes: number;
  passing_score: number;
  status: "draft" | "active" | "archived";
  /** Status to restore on unarchive. */
  pre_archive_status: "draft" | "active";
  available_from: string | null;
  available_until: string | null;
  max_attempts: number;
  monitoring_enabled: boolean;
  shuffle_questions: boolean;
  shuffle_options: boolean;
  disable_copy_paste: boolean;
  unanswered_counts_as_wrong: boolean;
  requires_assignment: boolean;
  exclude_completed_examinees: boolean;
  results_release_at: string | null;
  show_correct_answers: "never" | "after_release" | "immediately";
  is_practice: boolean;
  presentation_mode: "one_per_page" | "section_per_page" | "scroll_all";
  max_tab_switches: number | null;
  created_by: number;
  created_at: string;
  updated_at: string;
  approval_status: "not_submitted" | "pending" | "approved" | "rejected";
  submitted_by: number | null;
  submitted_at: string | null;
  reviewed_by: number | null;
  reviewed_at: string | null;
  rejection_note: string;
  approval_events: ExamApprovalEvent[];
}

export interface DemoPool {
  id: number;
  exam: number;
  name: string;
  draw_count: number;
  order: number;
}

export interface DemoAssignment {
  id: number;
  exam: number;
  user: number;
  status: string;
  extra_time_minutes: number;
  attempts_override: number | null;
}

export interface DemoResponse {
  id: number;
  question: number;
  answer_text: string;
  time_spent: number;
  is_correct: boolean;
  flagged_for_review: boolean;
  points_awarded: number | null;
  grader_comment: string;
}

/** How a seeded (or the signed-in examinee's own) running session behaves on the live feed. */
export interface LiveProfile {
  /** Typical Exam Behavior Index (0-100) this session hovers around. */
  baseEbi: number;
  /** Seed for the drifting signals; stable per session. */
  seed: number;
  /** A seeded session loops its clock so the grid never runs dry during a long demo. */
  loop: boolean;
  /** Seconds into the exam when the session was loaded (for the looping clock). */
  elapsedAtLoad: number;
  /** Wall-clock ms the session was loaded at. */
  loadedAt: number;
  /** Alerts raised live since load (adds to the row's counters). */
  extraEvents: number;
}

export interface DemoSession {
  id: string;
  user_id: number;
  exam_id: number;
  status: ExamSession["status"];
  started_at: string;
  exam_started_at: string | null;
  submitted_at: string | null;
  /** While running: the wall-clock deadline. */
  deadline_at: string | null;
  /** Seconds left, frozen whenever the clock is not running (setup, paused, finished). */
  time_remaining: number;
  paused_at: string | null;
  pause_reason: string;
  accommodation_extra_minutes: number;
  question_order: number[];
  option_order: Record<string, string[]>;
  responses: DemoResponse[];
  total_score: number | null;
  percentage_score: number | null;
  passed: boolean | null;
  seat_label: string | null;
  ebi_average: number | null;
  ebi_sample_count: number;
  /** Behaviour events by kind (the live total also adds `live.extraEvents`). */
  events: Partial<Record<BehaviorEventType, number>>;
  /** Tab switches / fullscreen exits logged by the examinee's browser. */
  session_logs: { event_type: string; details: Record<string, unknown>; created_at: string }[];
  live?: LiveProfile;
}

export interface RoleAccess {
  modules: Record<string, boolean>;
  actions: Record<string, boolean>;
}

export interface UserOverrides {
  modules: Record<string, "grant" | "deny">;
  actions: Record<string, "grant" | "deny">;
}

export interface DemoStore {
  /** Wall-clock ms the store was built at; seed times are relative to it. */
  now0: number;
  users: DemoUser[];
  departments: Department[];
  categories: ExamCategory[];
  exams: DemoExam[];
  questions: Record<number, Question[]>;
  sections: Record<number, ExamSection[]>;
  pools: Record<number, DemoPool[]>;
  assignments: Record<number, DemoAssignment[]>;
  sessions: DemoSession[];
  alerts: AlertRow[];
  snapshots: SessionSnapshotRow[];
  roleAccess: Record<string, RoleAccess>;
  userOverrides: Record<number, UserOverrides>;
  seq: Record<
    | "exam"
    | "question"
    | "section"
    | "pool"
    | "assignment"
    | "attachment"
    | "response"
    | "user"
    | "department"
    | "category"
    | "alert"
    | "event"
    | "snapshot",
    number
  >;
}

export const ROLES: Role[] = [
  "ADMIN",
  "GUIDANCE_STAFF",
  "PROGRAM_HEAD",
  "FACULTY",
  "PROCTOR",
  "STUDENT",
];

let current: DemoStore | null = null;
let factory: (() => DemoStore) | null = null;

/** Register how to build a fresh store (the seed); kept out of this file so types stay light. */
export function setStoreFactory(build: () => DemoStore): void {
  factory = build;
  current = null;
}

export function getStore(): DemoStore {
  if (!current) {
    if (!factory) throw new Error("Demo store factory is not registered");
    current = factory();
  }
  return current;
}

/** Throw away every change and rebuild the seed data. */
export function resetStore(): DemoStore {
  current = null;
  return getStore();
}

export function nextId(store: DemoStore, key: keyof DemoStore["seq"]): number {
  store.seq[key] += 1;
  return store.seq[key];
}
