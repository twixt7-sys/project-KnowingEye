import { API_BASE_URL } from "@/core/config/env";
import { ApiError } from "@/shared/lib/api-error";
import {
  ATTACHMENT_IMAGE_COMPRESSION,
  AVATAR_COMPRESSION,
  OPTION_IMAGE_COMPRESSION,
  compressImage,
} from "@/shared/lib/image-compress";
import { type QueryParamValue, toQuery } from "@/shared/lib/query-params";
import { tokenStore } from "@/shared/lib/token-store";
import type {
  AccessMap,
  AlertRow,
  AuthUser,
  BehaviorLogRow,
  CompletedExamineesResponse,
  Department,
  Exam,
  ExamCategory,
  ExamPreview,
  ExamSection,
  ExamSession,
  FrameAnalysis,
  IntegrityParams,
  IntegrityReport,
  IntegritySessionsResponse,
  ProfileUser,
  PublishReadiness,
  Question,
  QuestionAttachment,
  ReportSummary,
  ResponseData,
  Role,
  RoleAccessConfig,
  RolePermissionsMatrix,
  SchoolYearDetail,
  SchoolYearReport,
  SessionDepartmentAnalytics,
  SessionExamBehaviorIndex,
  SessionReportRow,
  SessionSnapshotRow,
  SubmitSessionData,
  UserPermissions,
  UserStats,
} from "@/shared/types/api";
import type { PaginatedResponse } from "@/shared/types/api";

/**
 * Fired on every 403 so the auth provider can re-read the access map: a refusal
 * usually means an admin changed this user's permissions since it was loaded.
 */
export const FORBIDDEN_EVENT = "knowing-eye:forbidden";

function notifyForbidden() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(FORBIDDEN_EVENT));
}

/** The backend's `max_page_size` (core/pagination.py) - the biggest page one request can return. */
const LIST_ALL_PAGE_SIZE = 100;
/** Backstop so a misbehaving `next` link can never loop forever. */
const LIST_ALL_MAX_PAGES = 50;
/**
 * Pages in flight at once. Bounded because the API sits behind a small database
 * connection pool: a long list must not fan out into dozens of simultaneous requests.
 */
const LIST_ALL_CONCURRENCY = 4;

class ApiClient {
  constructor(public baseURL: string) {}

  /**
   * Read every page of a list endpoint.
   *
   * DRF list endpoints paginate at 10 by default, so reading only `results`
   * silently drops everything past the first page: the 11th exam, department
   * or alert simply never shows up. Unpaginated endpoints (plain arrays) are
   * returned as they come.
   *
   * Page 1 reports the total `count`, so the remaining pages are requested
   * a few at a time instead of one round trip after another. `next` stays the source
   * of truth: if the count was short, the loop below keeps following it.
   */
  private async listAll<T>(
    path: string,
    params: Record<string, QueryParamValue> = {},
  ): Promise<T[]> {
    const fetchPage = (page: number) =>
      this.request<PaginatedResponse<T> | T[]>(
        `${path}${toQuery({ ...params, page, page_size: LIST_ALL_PAGE_SIZE })}`,
      );

    const first = await fetchPage(1);
    if (Array.isArray(first)) return first;
    const items: T[] = [...(first.results ?? [])];
    if (!first.next) return items;

    const lastPage = Math.min(
      Math.max(2, Math.ceil((first.count ?? 0) / LIST_ALL_PAGE_SIZE)),
      LIST_ALL_MAX_PAGES,
    );
    const rest: (PaginatedResponse<T> | T[])[] = [];
    let nextPage = 2;
    let failed = false;
    const worker = async () => {
      while (!failed && nextPage <= lastPage) {
        const page = nextPage;
        nextPage += 1;
        try {
          rest[page - 2] = await fetchPage(page);
        } catch (err) {
          // Page 1 already worked, so a 404 here is DRF's "Invalid page": the list
          // shrank after `count` was read. Treat it as the end, not a failed load.
          if (err instanceof ApiError && err.status === 404) {
            rest[page - 2] = { count: 0, next: null, previous: null, results: [] };
            continue;
          }
          failed = true;
          throw err;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(LIST_ALL_CONCURRENCY, lastPage - 1) }, worker));
    let last: PaginatedResponse<T> | T[] = first;
    for (const data of rest) {
      items.push(...(Array.isArray(data) ? data : (data.results ?? [])));
      last = data;
    }

    for (let page = lastPage + 1; page <= LIST_ALL_MAX_PAGES; page += 1) {
      if (Array.isArray(last) || !last.next) break;
      last = await fetchPage(page);
      items.push(...(Array.isArray(last) ? last : (last.results ?? [])));
    }
    return items;
  }

  // Access tokens are short-lived and several polling loops (autosave,
  // heartbeat, monitoring frames) can all hit a 401 in the same tick. The
  // backend rotates + blacklists refresh tokens on use (SIMPLE_JWT
  // ROTATE_REFRESH_TOKENS/BLACKLIST_AFTER_ROTATION), so if each caller ran
  // its own refresh() they'd race on the same stored refresh token: the
  // first swap succeeds, every other concurrent call then sends the
  // already-rotated token, gets rejected, and calls tokenStore.clear() -
  // wiping out the valid tokens the first call just saved and logging the
  // user out mid-exam. Sharing one in-flight promise means every concurrent
  // 401 awaits the same single refresh instead.
  private refreshPromise: Promise<boolean> | null = null;

  private refresh(): Promise<boolean> {
    if (!this.refreshPromise) {
      this.refreshPromise = this.doRefresh().finally(() => {
        this.refreshPromise = null;
      });
    }
    return this.refreshPromise;
  }

  private async doRefresh(): Promise<boolean> {
    const refresh = tokenStore.refresh;
    if (!refresh) return false;
    const res = await fetch(`${this.baseURL}/auth/token/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
    });
    if (!res.ok) {
      tokenStore.clear();
      return false;
    }
    const data = await res.json();
    tokenStore.set(data.access, data.refresh ?? refresh);
    return true;
  }

  async request<T>(endpoint: string, options: RequestInit = {}, retry = true): Promise<T> {
    const url = `${this.baseURL}${endpoint}`;
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...((options.headers as Record<string, string>) ?? {}),
    };
    if (!(options.body instanceof FormData) && options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    if (tokenStore.access) {
      headers.Authorization = `Bearer ${tokenStore.access}`;
    }

    const res = await fetch(url, { ...options, headers });

    if (res.status === 401 && retry && tokenStore.refresh) {
      const ok = await this.refresh();
      if (ok) return this.request<T>(endpoint, options, false);
    }

    if (!res.ok) {
      if (res.status === 403) notifyForbidden();
      const raw = await res.text();
      let body: unknown = raw;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        /* keep plain-text/HTML error body */
      }
      throw new ApiError(res.status, body);
    }

    const raw = await res.text();
    if (!raw) {
      return undefined as T;
    }
    const ctype = res.headers.get("content-type") ?? "";
    if (ctype.includes("application/json")) {
      return JSON.parse(raw) as T;
    }
    return raw as unknown as T;
  }

  async login(credentials: { username: string; password: string }) {
    const data = await this.request<{
      access: string;
      refresh: string;
      user: AuthUser;
    }>("/auth/token/", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    tokenStore.set(data.access, data.refresh);
    return data;
  }

  async register(userData: {
    username: string;
    email: string;
    password: string;
    password2: string;
    first_name: string;
    last_name: string;
    avatar?: File | null;
    role?: Role;
  }) {
    const form = new FormData();
    form.append("username", userData.username);
    form.append("email", userData.email);
    form.append("password", userData.password);
    form.append("password2", userData.password2);
    form.append("first_name", userData.first_name);
    form.append("last_name", userData.last_name);
    if (userData.avatar) {
      form.append("avatar", await compressImage(userData.avatar, AVATAR_COMPRESSION));
    }
    if (userData.role) {
      form.append("role", userData.role);
    }
    return this.request<{
      message: string;
      user: AuthUser;
      verification_email_sent: boolean;
    }>("/auth/register/", {
      method: "POST",
      body: form,
    });
  }

  async getProfile() {
    return this.request<ProfileUser>("/auth/profile/me/");
  }

  /** This user's role, visible modules, and granted actions - the single source of truth for nav/route gating. */
  async getAccessMap() {
    return this.request<AccessMap>("/auth/access-map/");
  }

  async updateProfile(patch: Partial<ProfileUser>) {
    return this.request<{ message: string; user: ProfileUser }>("/auth/profile/update_profile/", {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  }

  async changePassword(body: {
    old_password: string;
    new_password: string;
    new_password2: string;
  }) {
    return this.request<{ message: string }>("/auth/profile/change-password/", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async uploadAvatar(file: File) {
    const form = new FormData();
    form.append("avatar", await compressImage(file, AVATAR_COMPRESSION));
    return this.request<ProfileUser>("/auth/profile/avatar/", {
      method: "POST",
      body: form,
    });
  }

  async requestEmailVerification() {
    return this.request<{ message: string; debug_code?: string }>(
      "/auth/profile/verify-email/request/",
      { method: "POST" },
    );
  }

  async confirmEmailVerification(code: string) {
    return this.request<{ message: string; user: ProfileUser }>(
      "/auth/profile/verify-email/confirm/",
      { method: "POST", body: JSON.stringify({ code }) },
    );
  }

  async listUsers(params?: {
    role?: string;
    search?: string;
    page?: number;
    page_size?: number;
  }) {
    return this.request<PaginatedResponse<ProfileUser>>(`/auth/users/${toQuery(params)}`);
  }

  async getUserStats() {
    return this.request<UserStats>("/auth/users/stats/");
  }

  async activateUser(id: number) {
    return this.request<ProfileUser>(`/auth/users/${id}/activate/`, { method: "POST" });
  }

  async deactivateUser(id: number) {
    return this.request<ProfileUser>(`/auth/users/${id}/deactivate/`, { method: "POST" });
  }

  async setUserRole(id: number, role: string) {
    return this.request<ProfileUser>(`/auth/users/${id}/set-role/`, {
      method: "POST",
      body: JSON.stringify({ role }),
    });
  }

  /** Manage Access: current module/action overrides for a user (admin only). */
  async getUserPermissions(id: number) {
    return this.request<UserPermissions>(`/auth/users/${id}/permissions/`);
  }

  /** Manage Access: set module/action overrides for a user (admin only). */
  async setUserPermissions(
    id: number,
    body: {
      modules?: Record<string, "grant" | "deny" | null>;
      /** `null` clears the user's override so the action follows their role again. */
      actions?: Record<string, boolean | null>;
    },
  ) {
    return this.request<AccessMap>(`/auth/users/${id}/permissions/`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  }

  /** Role Permissions: every editable role's module/action configuration (admin only). */
  async getRolePermissions() {
    return this.request<RolePermissionsMatrix>("/auth/roles/permissions/");
  }

  /**
   * Role Permissions: change one role's configuration (admin only). Applies to every
   * user of the role on their next request. `{ reset: true }` restores the defaults.
   */
  async setRolePermissions(
    role: string,
    body:
      | { modules?: Record<string, boolean>; actions?: Record<string, boolean> }
      | { reset: true },
  ) {
    return this.request<RoleAccessConfig>(`/auth/roles/${role}/permissions/`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  }

  async listDepartments(params?: { active_only?: boolean }) {
    return this.listAll<Department>("/departments/", {
      active_only: params?.active_only ? 1 : undefined,
    });
  }

  async createDepartment(payload: Pick<Department, "name" | "abbreviation"> & Partial<Department>) {
    return this.request<Department>("/departments/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async updateDepartment(id: number, payload: Partial<Department>) {
    return this.request<Department>(`/departments/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async deleteDepartment(id: number) {
    return this.request<void>(`/departments/${id}/`, { method: "DELETE" });
  }

  async getExams(params?: {
    status?: string;
    search?: string;
    category?: number | string;
    departments?: number | string;
    ordering?: string;
  }) {
    return this.listAll<Exam>("/exams/", params);
  }

  async listCategories(params?: { active_only?: boolean }) {
    return this.listAll<ExamCategory>("/categories/", {
      active_only: params?.active_only ? 1 : undefined,
    });
  }

  async createCategory(payload: Pick<ExamCategory, "name" | "slug"> & Partial<ExamCategory>) {
    return this.request<ExamCategory>("/categories/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async getMyExams() {
    return this.request<Exam[]>("/exams/mine/");
  }

  async duplicateExam(id: number) {
    return this.request<{ message: string; exam: Exam }>(`/exams/${id}/duplicate/`, {
      method: "POST",
    });
  }

  async getExamAnalytics(id: number) {
    return this.request<{
      exam_id: number;
      session_count: number;
      questions: {
        question_id: number;
        order: number;
        question_type: string;
        points: number;
        response_count: number;
        correct_count: number;
        correct_pct: number;
        avg_time_spent: number;
      }[];
    }>(`/exams/${id}/analytics/`);
  }

  async listExamAssignments(examId: number) {
    return this.request<
      {
        id: number;
        user: number;
        user_email: string;
        user_name: string;
        status: string;
        extra_time_minutes: number;
        attempts_override: number | null;
      }[]
    >(`/exams/${examId}/assignments/`);
  }

  async createExamAssignment(
    examId: number,
    payload: { user_id?: number; email?: string; extra_time_minutes?: number },
  ) {
    return this.request(`/exams/${examId}/assignments/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async importExamAssignments(examId: number, csv: string) {
    return this.request<{ created: number; updated: number; skipped?: string[] }>(
      `/exams/${examId}/assignments/import/`,
      { method: "POST", body: JSON.stringify({ csv }) },
    );
  }

  async listCompletedExaminees(examId: number) {
    return this.request<CompletedExamineesResponse>(`/exams/${examId}/completed-examinees/`);
  }

  async listExamSections(examId: number) {
    return this.request<ExamSection[]>(`/exams/${examId}/sections/`);
  }

  async createExamSection(
    examId: number,
    payload: { title: string; instructions?: string; order?: number; questions_per_page?: number },
  ) {
    return this.request<ExamSection>(`/exams/${examId}/sections/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async updateExamSection(
    examId: number,
    sectionId: number,
    payload: Partial<Pick<ExamSection, "title" | "instructions" | "order" | "questions_per_page">>,
  ) {
    return this.request<ExamSection>(`/exams/${examId}/sections/${sectionId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async deleteExamSection(examId: number, sectionId: number) {
    return this.request<void>(`/exams/${examId}/sections/${sectionId}/`, {
      method: "DELETE",
    });
  }

  async listQuestionPools(examId: number) {
    return this.request<
      { id: number; name: string; draw_count: number; order: number; question_count: number }[]
    >(`/exams/${examId}/pools/`);
  }

  async createQuestionPool(
    examId: number,
    payload: { name: string; draw_count: number; order?: number },
  ) {
    return this.request(`/exams/${examId}/pools/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async getExam(id: number) {
    return this.request<Exam>(`/exams/${id}/`);
  }

  /** The exam as a student would be handed it, with no attempt created. */
  async getExamPreview(id: number) {
    return this.request<ExamPreview>(`/exams/${id}/preview/`);
  }

  async createExam(payload: Partial<Exam>) {
    return this.request<Exam>("/exams/", { method: "POST", body: JSON.stringify(payload) });
  }

  async updateExam(id: number, payload: Partial<Exam>) {
    return this.request<Exam>(`/exams/${id}/`, { method: "PATCH", body: JSON.stringify(payload) });
  }

  async deleteExam(id: number) {
    return this.request<void>(`/exams/${id}/`, { method: "DELETE" });
  }

  async publishExam(id: number) {
    return this.request<{ message: string; exam: Exam }>(`/exams/${id}/publish/`, {
      method: "POST",
    });
  }

  async unpublishExam(id: number) {
    return this.request<{ message: string; exam: Exam }>(`/exams/${id}/unpublish/`, {
      method: "POST",
    });
  }

  async archiveExam(id: number) {
    return this.request<{ message: string }>(`/exams/${id}/archive/`, { method: "POST" });
  }

  async unarchiveExam(id: number) {
    return this.request<{ message: string; exam: Exam }>(`/exams/${id}/unarchive/`, {
      method: "POST",
    });
  }

  async submitExamForReview(id: number) {
    return this.request<{ message: string; exam: Exam }>(`/exams/${id}/submit/`, {
      method: "POST",
    });
  }

  async approveExam(id: number) {
    return this.request<{ message: string; exam: Exam }>(`/exams/${id}/approve/`, {
      method: "POST",
    });
  }

  async rejectExam(id: number, note: string) {
    return this.request<{ message: string; exam: Exam }>(`/exams/${id}/reject/`, {
      method: "POST",
      body: JSON.stringify({ note }),
    });
  }

  async getPendingReviewExams() {
    const data = await this.request<{ results?: Exam[]; count?: number } | Exam[]>(
      "/exams/pending-review/",
    );
    return Array.isArray(data) ? data : (data.results ?? []);
  }

  async listQuestions(examId: number) {
    return this.request<Question[]>(`/exams/${examId}/questions/`);
  }

  async createQuestion(examId: number, payload: Partial<Question>) {
    return this.request<Question>(`/exams/${examId}/questions/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async updateQuestion(examId: number, questionId: number, payload: Partial<Question>) {
    return this.request<Question>(`/exams/${examId}/questions/${questionId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async deleteQuestion(examId: number, questionId: number) {
    return this.request<void>(`/exams/${examId}/questions/${questionId}/`, { method: "DELETE" });
  }

  async getExamReadiness(examId: number) {
    return this.request<PublishReadiness>(`/exams/${examId}/readiness/`);
  }

  async importQuestions(examId: number, questions: Record<string, unknown>[]) {
    return this.request<{ imported: number; questions: Question[] }>(
      `/exams/${examId}/questions/import/`,
      { method: "POST", body: JSON.stringify({ questions }) },
    );
  }

  /** Validate an import batch without saving; rejects with row issues when invalid. */
  async checkQuestionImport(examId: number, questions: Record<string, unknown>[]) {
    return this.request<{ valid: true; count: number }>(`/exams/${examId}/questions/import/`, {
      method: "POST",
      body: JSON.stringify({ questions, dry_run: true }),
    });
  }

  async reorderQuestions(examId: number, questionIds: number[]) {
    return this.request<Question[]>(`/exams/${examId}/questions/reorder/`, {
      method: "POST",
      body: JSON.stringify({ question_ids: questionIds }),
    });
  }

  async uploadQuestionAttachment(examId: number, questionId: number, file: File, caption?: string) {
    const form = new FormData();
    form.append("file", await compressImage(file, ATTACHMENT_IMAGE_COMPRESSION));
    if (caption) form.append("caption", caption);
    return this.request<QuestionAttachment>(
      `/exams/${examId}/questions/${questionId}/attachments/`,
      { method: "POST", body: form },
    );
  }

  async deleteQuestionAttachment(examId: number, questionId: number, attachmentId: number) {
    return this.request<void>(
      `/exams/${examId}/questions/${questionId}/attachments/${attachmentId}/`,
      { method: "DELETE" },
    );
  }

  /** Uploads an answer-choice picture; works before the question has been saved. */
  async uploadOptionImage(examId: number, file: File) {
    const form = new FormData();
    form.append("file", await compressImage(file, OPTION_IMAGE_COMPRESSION));
    return this.request<{ url: string }>(`/exams/${examId}/option-image/`, {
      method: "POST",
      body: form,
    });
  }

  async startExamSession(examId: number) {
    const res = await this.request<{ session: ExamSession }>("/sessions/start/", {
      method: "POST",
      body: JSON.stringify({ exam: examId }),
    });
    return res.session;
  }

  async beginExamSession(sessionId: string) {
    const res = await this.request<{ session: ExamSession }>(`/sessions/${sessionId}/begin/`, {
      method: "POST",
    });
    return res.session;
  }

  /** Abandon a not-yet-started proctoring setup so it stops blocking other exams. */
  async cancelSetupSession(sessionId: string) {
    return this.request<{ message: string }>(`/sessions/${sessionId}/cancel-setup/`, {
      method: "POST",
    });
  }

  async submitExamSession(sessionId: string, data: SubmitSessionData) {
    return this.request<{ session: ExamSession; results: Record<string, unknown> }>(
      `/sessions/${sessionId}/submit/`,
      { method: "POST", body: JSON.stringify(data) },
    );
  }

  async getSession(sessionId: string) {
    return this.request<ExamSession>(`/sessions/${sessionId}/`);
  }

  async saveSessionResponses(sessionId: string, responses: ResponseData[]) {
    return this.request<{ saved: number }>(`/sessions/${sessionId}/responses/`, {
      method: "PATCH",
      body: JSON.stringify({ responses }),
    });
  }

  async sessionHeartbeat(sessionId: string) {
    return this.request<{
      server_now: string;
      deadline_at: string | null;
      time_remaining_seconds: number;
      status: string;
      pause_reason?: string;
    }>(`/sessions/${sessionId}/heartbeat/`, { method: "POST" });
  }

  async logSessionEvent(
    sessionId: string,
    event_type: "tab_hidden" | "tab_visible" | "fullscreen_exit",
    details?: Record<string, unknown>,
  ) {
    return this.request(`/sessions/${sessionId}/log-event/`, {
      method: "POST",
      body: JSON.stringify({ event_type, details }),
    });
  }

  async recalculateSession(sessionId: string) {
    return this.request<ExamSession>(`/sessions/${sessionId}/recalculate/`, { method: "POST" });
  }

  async gradeResponse(
    responseId: number,
    payload: {
      is_correct?: boolean;
      points_awarded?: number;
      grader_comment?: string;
      flagged_for_review?: boolean;
      send_email?: boolean;
    },
  ) {
    return this.request(`/responses/${responseId}/grade/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async listSessions(params?: { status?: string; exam?: number; user?: number }) {
    const qs = params ? `?${new URLSearchParams(params as Record<string, string>).toString()}` : "";
    const data = await this.request<{ results?: ExamSession[] } | ExamSession[]>(`/sessions/${qs}`);
    return Array.isArray(data) ? data : (data.results ?? []);
  }

  /** Stop an in-progress exam's clock until it is resumed (needs `sessions.pause`). */
  async pauseSession(sessionId: string, reason?: string) {
    return this.request<{ message: string; status: string; time_remaining_seconds: number }>(
      `/sessions/${sessionId}/pause/`,
      { method: "POST", body: JSON.stringify(reason?.trim() ? { reason: reason.trim() } : {}) },
    );
  }

  async resumeSession(sessionId: string) {
    return this.request<{ message: string; status: string; time_remaining_seconds: number }>(
      `/sessions/${sessionId}/resume/`,
      { method: "POST" },
    );
  }

  async terminateSession(sessionId: string) {
    return this.request<{ message: string }>(`/sessions/${sessionId}/terminate/`, {
      method: "POST",
    });
  }

  async sendFrame(body: { image: string; session_id: string }) {
    return this.request<{
      status: string;
      session_id: string;
      pipeline_mode: string;
      analysis: FrameAnalysis;
      persisted: { behavior_logs: number; alerts: number };
    }>("/monitoring/frame/", { method: "POST", body: JSON.stringify(body) });
  }

  async enrollReference(body: { image: string; images?: string[]; session_id: string }) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 90_000);
    try {
      return await this.request<{ ok: boolean; message?: string; pipeline_mode: string }>(
        "/monitoring/enroll/",
        { method: "POST", body: JSON.stringify(body), signal: controller.signal },
      );
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async getMonitoringHealth() {
    return this.request<{ status: string; pipeline_mode: string; service: string }>(
      "/monitoring/health/",
    );
  }

  async listBehaviorLogs(params?: { session?: string; event_type?: string }) {
    const qs = params ? `?${new URLSearchParams(params as Record<string, string>).toString()}` : "";
    const data = await this.request<{ results?: BehaviorLogRow[] } | BehaviorLogRow[]>(
      `/behavior/logs/${qs}`,
    );
    return Array.isArray(data) ? data : (data.results ?? []);
  }

  async listAlerts(params?: { session?: string; resolved?: boolean; severity?: string }) {
    return this.listAll<AlertRow>("/behavior/alerts/", params);
  }

  async resolveAlert(alertId: string) {
    return this.request<AlertRow>(`/behavior/alerts/${alertId}/resolve/`, { method: "POST" });
  }

  async resolveAlertsBulk(params: { session?: string; alert_type?: string }) {
    return this.request<{ updated: number }>(`/behavior/alerts/resolve_all/`, {
      method: "POST",
      body: JSON.stringify(params),
    });
  }

  /** Evidence snapshots (warning frames, last frames before a termination), oldest first. */
  async listSessionSnapshots(params: { session: string; kind?: "warning" | "termination" }) {
    return this.listAll<SessionSnapshotRow>("/monitoring/snapshots/", params);
  }

  /**
   * Fetch a snapshot JPEG with the caller's token and return it as a data URL
   * (an <img> tag cannot send the bearer token, and a data URL, unlike an
   * object URL, needs no cleanup when several views share the same image).
   */
  async getSnapshotImageSrc(snapshotId: string, retry = true): Promise<string> {
    const headers: Record<string, string> = { Accept: "image/jpeg" };
    if (tokenStore.access) {
      headers.Authorization = `Bearer ${tokenStore.access}`;
    }
    const res = await fetch(`${this.baseURL}/monitoring/snapshots/${snapshotId}/image/`, {
      headers,
    });
    if (res.status === 401 && retry && tokenStore.refresh && (await this.refresh())) {
      return this.getSnapshotImageSrc(snapshotId, false);
    }
    if (!res.ok) {
      throw new ApiError(res.status, await res.text());
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return `data:image/jpeg;base64,${btoa(binary)}`;
  }

  async getReportSummary() {
    return this.request<ReportSummary>("/reports/summary/");
  }

  async getIntegrityReport(params?: IntegrityParams) {
    return this.request<IntegrityReport>(`/reports/integrity/${toQuery(params)}`);
  }

  async listIntegritySessions(params?: IntegrityParams) {
    return this.request<IntegritySessionsResponse>(`/reports/integrity/sessions/${toQuery(params)}`);
  }

  async getSchoolYearReport(params?: { department?: number }) {
    return this.request<SchoolYearReport>(`/reports/school-years/${toQuery(params)}`);
  }

  async getSchoolYearDetail(startYear: number) {
    return this.request<SchoolYearDetail>(`/reports/school-years/${startYear}/`);
  }

  async listSessionReports(params?: {
    status?: string;
    exam?: number;
    department?: number;
    search?: string;
    /** Only sessions with a recorded pass (true) or fail (false) result. */
    passed?: boolean;
    /** started_at | submitted_at | percentage_score | exam_title, `-` prefix = descending. */
    ordering?: string;
    page?: number;
    page_size?: number;
  }) {
    return this.request<PaginatedResponse<SessionReportRow>>(
      `/reports/sessions/${toQuery(params)}`,
    );
  }

  async getSessionReport(sessionId: string) {
    return this.request<{
      session: ExamSession;
      exam_behavior_index: SessionExamBehaviorIndex;
      behavior_summary: { event_type: string; count: number; avg_score: number }[];
      behavior_logs: BehaviorLogRow[];
      alerts: AlertRow[];
      department_analytics: SessionDepartmentAnalytics | null;
    }>(`/reports/sessions/${sessionId}/`);
  }

  async getTimeseries() {
    return this.request<{
      sessions: { day: string; count: number }[];
      alerts: { day: string; count: number }[];
      behaviors: { day: string; count: number }[];
    }>("/reports/timeseries/");
  }

  private async downloadExport(path: string, accept: string, filename: string): Promise<void> {
    const url = `${this.baseURL}${path}`;
    const headers: Record<string, string> = { Accept: accept };
    if (tokenStore.access) {
      headers.Authorization = `Bearer ${tokenStore.access}`;
    }
    const res = await fetch(url, { headers });
    if (!res.ok) {
      const raw = await res.text();
      let body: unknown = raw;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        /* keep plain-text error body */
      }
      throw new ApiError(res.status, body);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(objectUrl);
  }

  async downloadSessionsCSV(): Promise<void> {
    return this.downloadExport("/reports/export/csv/", "text/csv", "knowing-eye-sessions.csv");
  }

  async downloadSessionsPDF(): Promise<void> {
    return this.downloadExport(
      "/reports/export/pdf/",
      "application/pdf",
      "knowing-eye-sessions.pdf",
    );
  }

  async downloadIntegrityCSV(params?: IntegrityParams): Promise<void> {
    return this.downloadExport(
      `/reports/integrity/export/csv/${toQuery(params)}`,
      "text/csv",
      "knowing-eye-integrity.csv",
    );
  }

  async downloadIntegrityPDF(params?: IntegrityParams): Promise<void> {
    return this.downloadExport(
      `/reports/integrity/export/pdf/${toQuery(params)}`,
      "application/pdf",
      "knowing-eye-integrity.pdf",
    );
  }

  async downloadSessionReportPDF(sessionId: string, filename?: string): Promise<void> {
    return this.downloadExport(
      `/reports/sessions/${sessionId}/pdf/`,
      "application/pdf",
      filename ?? `exam-report-${sessionId.slice(0, 8)}.pdf`,
    );
  }
}

export const apiClient = new ApiClient(API_BASE_URL);

export const examAPI = {
  startSession: (examId: number) => apiClient.startExamSession(examId),
  submitSession: (sessionId: string, responses: ResponseData[], timeRemaining: number) =>
    apiClient.submitExamSession(sessionId, {
      responses,
      time_remaining: timeRemaining,
    }),
  getSession: (sessionId: string) => apiClient.getSession(sessionId),
  sendMonitoringFrame: async (image: string, sessionId: string) => {
    try {
      return await apiClient.sendFrame({ image, session_id: sessionId });
    } catch (e) {
      console.warn("monitoring frame send failed", e);
    }
  },
};
