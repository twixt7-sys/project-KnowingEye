import type {
  Exam,
  ExamSession,
  PaginatedResponse,
  Question,
  SessionReportRow,
} from "@/shared/types/api";
import { beforeEach, describe, expect, it } from "vitest";
import { NOT_AVAILABLE_DETAIL, handleDemoRequest } from "./router";
import { buildSeed } from "./seed";
import { getStore, resetStore, setStoreFactory } from "./store";

const NOW = Date.UTC(2026, 11, 3, 4, 0, 0);

interface Reply<T = unknown> {
  status: number;
  body: T;
}

async function api<T = unknown>(
  method: string,
  path: string,
  opts: { token?: string | null; body?: unknown; now?: number } = {},
): Promise<Reply<T>> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const reply = await handleDemoRequest(
    { method, url: `/api${path}`, headers, body: opts.body },
    getStore(),
    opts.now ?? NOW,
  );
  return { status: reply.status, body: reply.body as T };
}

async function login(username: string, password = "anything") {
  const res = await api<{ access: string; refresh: string; user: { id: number; role: string } }>(
    "POST",
    "/auth/token/",
    { body: { username, password } },
  );
  return res;
}

beforeEach(() => {
  setStoreFactory(() => buildSeed(NOW));
  resetStore();
});

describe("demo API: auth", () => {
  it("signs in the two demo accounts with any password", async () => {
    const admin = await login("admin", "x");
    expect(admin.status).toBe(200);
    expect(admin.body.user.role).toBe("ADMIN");
    const student = await login("student", "totally-wrong");
    expect(student.status).toBe(200);
    expect(student.body.user.role).toBe("STUDENT");
    expect((await login("nobody")).status).toBe(401);
  });

  it("serves profile, access map, refresh and email verification", async () => {
    const { body } = await login("admin");
    const me = await api<{ username: string }>("GET", "/auth/profile/me/", { token: body.access });
    expect(me.status).toBe(200);
    expect(me.body.username).toBe("admin");

    const access = await api<{ role: string; modules: string[]; permissions: string[] }>(
      "GET",
      "/auth/access-map/",
      { token: body.access },
    );
    expect(access.body.modules).toEqual(
      expect.arrayContaining(["exams", "monitoring", "reports", "user-mgmt", "settings"]),
    );
    expect(access.body.permissions).toContain("sessions.pause");

    const refreshed = await api<{ access: string }>("POST", "/auth/token/refresh/", {
      body: { refresh: body.refresh },
    });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.access).toMatch(/^demo\.access\./);

    expect(
      (await api("POST", "/auth/profile/verify-email/request/", { token: body.access })).status,
    ).toBe(200);
    const confirmed = await api<{ user: { email_verified: boolean } }>(
      "POST",
      "/auth/profile/verify-email/confirm/",
      { token: body.access, body: { code: "123456" } },
    );
    expect(confirmed.body.user.email_verified).toBe(true);
  });

  it("limits an examinee's access map and rejects requests without a token", async () => {
    const { body } = await login("student");
    const access = await api<{ modules: string[]; permissions: string[] }>(
      "GET",
      "/auth/access-map/",
      {
        token: body.access,
      },
    );
    expect(access.body.modules).not.toContain("user-mgmt");
    expect(access.body.permissions).toEqual([]);
    expect((await api("GET", "/auth/profile/me/")).status).toBe(401);
    expect((await api("GET", "/auth/users/", { token: body.access })).status).toBe(403);
  });

  it("registers a demo student who can then sign in", async () => {
    const form = new FormData();
    form.append("username", "new.student");
    form.append("email", "new@student.example");
    form.append("password", "supersecret");
    form.append("password2", "supersecret");
    form.append("first_name", "New");
    form.append("last_name", "Student");
    const reply = await handleDemoRequest(
      { method: "POST", url: "/api/auth/register/", form },
      getStore(),
      NOW,
    );
    expect(reply.status).toBe(201);
    const signedIn = await login("new.student");
    expect(signedIn.body.user.role).toBe("STUDENT");
    const duplicate = await handleDemoRequest(
      { method: "POST", url: "/api/auth/register/", form },
      getStore(),
      NOW,
    );
    expect(duplicate.status).toBe(400);
  });
});

describe("demo API: exams", () => {
  it("lists a varied set of exams and creates a new one that then appears", async () => {
    const { body } = await login("admin");
    const token = body.access;
    const list = await api<PaginatedResponse<Exam>>("GET", "/exams/?page_size=100", { token });
    expect(list.body.count).toBe(8);
    const statuses = new Set(list.body.results.map((e) => e.status));
    expect(statuses).toEqual(new Set(["draft", "active", "archived"]));

    const created = await api<Exam>("POST", "/exams/", {
      token,
      body: { title: "Demo Created Exam", duration_minutes: 30, passing_score: 70 },
    });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe("draft");

    const after = await api<PaginatedResponse<Exam>>("GET", "/exams/?page_size=100", { token });
    expect(after.body.count).toBe(9);
    expect(after.body.results[0]?.title).toBe("Demo Created Exam");
  });

  it("adds a question, blocks publishing until ready, then publishes", async () => {
    const { body } = await login("admin");
    const token = body.access;
    const created = await api<Exam>("POST", "/exams/", { token, body: { title: "Publish me" } });
    const id = created.body.id;
    const blocked = await api("POST", `/exams/${id}/publish/`, { token });
    expect(blocked.status).toBe(400);

    await api("POST", `/exams/${id}/questions/`, {
      token,
      body: {
        question_text: "2 + 2?",
        question_type: "multiple_choice",
        options: [{ text: "3" }, { text: "4" }],
        correct_answer: "4",
        points: 1,
      },
    });
    const day = 86_400_000;
    await api("PATCH", `/exams/${id}/`, {
      token,
      body: {
        available_from: new Date(NOW + day).toISOString(),
        available_until: new Date(NOW + 5 * day).toISOString(),
      },
    });
    const readiness = await api<{ ready: boolean }>("GET", `/exams/${id}/readiness/`, { token });
    expect(readiness.body.ready).toBe(true);
    const published = await api<{ exam: Exam }>("POST", `/exams/${id}/publish/`, { token });
    expect(published.status).toBe(200);
    expect(published.body.exam.status).toBe("active");
  });

  it("gives an examinee only published exams with attempt metadata", async () => {
    const { body } = await login("student");
    const mine = await api<(Exam & { attempts_remaining: number })[]>("GET", "/exams/mine/", {
      token: body.access,
    });
    expect(mine.status).toBe(200);
    expect(mine.body.every((e) => e.status === "active")).toBe(true);
    expect(mine.body.length).toBeGreaterThanOrEqual(3);
    expect(mine.body.find((e) => e.title === "Data Structures Midterm")?.attempts_remaining).toBe(
      1,
    );
  });
});

describe("demo API: taking an exam", () => {
  it("runs start, begin, answer, submit and then shows results computed from the answers", async () => {
    const student = (await login("student")).body;
    const admin = (await login("admin")).body;
    const exams = await api<(Exam & { id: number })[]>("GET", "/exams/mine/", {
      token: student.access,
    });
    const exam = exams.body.find((e) => e.title === "Data Structures Midterm");
    expect(exam).toBeTruthy();
    const examId = exam?.id as number;

    const started = await api<{ session: ExamSession }>("POST", "/sessions/start/", {
      token: student.access,
      body: { exam: examId },
    });
    expect(started.status).toBe(201);
    expect(started.body.session.status).toBe("setup");
    const sessionId = started.body.session.id;

    const begun = await api<{ session: ExamSession }>("POST", `/sessions/${sessionId}/begin/`, {
      token: student.access,
    });
    expect(begun.body.session.status).toBe("in_progress");
    expect(begun.body.session.exam.questions?.[0]).not.toHaveProperty("correct_answer");

    // The examiner sees the new attempt on the live list.
    const live = await api<PaginatedResponse<SessionReportRow>>(
      "GET",
      "/reports/sessions/?status=in_progress,paused&page_size=100",
      { token: admin.access },
    );
    expect(live.body.results.some((r) => r.id === sessionId)).toBe(true);

    // Answer everything correctly except the first question.
    const key = await api<Question[]>("GET", `/exams/${examId}/questions/`, {
      token: admin.access,
    });
    const responses = key.body.map((q, index) => ({
      question_id: q.id,
      answer_text:
        index === 0
          ? "wrong"
          : q.question_type === "true_false"
            ? (q.correct_answer ?? "").replace(/^./, (c) => c.toUpperCase())
            : (q.correct_answer ?? ""),
      time_spent: 20,
      flagged_for_review: index === 1,
    }));
    const saved = await api<{ saved: number }>("PATCH", `/sessions/${sessionId}/responses/`, {
      token: student.access,
      body: { responses: responses.slice(0, 2) },
    });
    expect(saved.body.saved).toBe(2);

    const submitted = await api<{
      session: ExamSession;
      results: { status: string; percentage_score: number };
    }>("POST", `/sessions/${sessionId}/submit/`, {
      token: student.access,
      body: { responses, time_remaining: 1200 },
    });
    expect(submitted.status).toBe(200);
    expect(submitted.body.results.status).toBe("completed");
    const totalPoints = key.body.reduce((sum, q) => sum + q.points, 0);
    const first = key.body[0] as Question;
    expect(submitted.body.results.percentage_score).toBeCloseTo(
      ((totalPoints - first.points) / totalPoints) * 100,
      1,
    );

    // The results page reads the report list, then the report.
    const rows = await api<PaginatedResponse<SessionReportRow>>(
      "GET",
      `/reports/sessions/?exam=${examId}`,
      {
        token: student.access,
      },
    );
    expect(rows.body.results[0]?.id).toBe(sessionId);
    expect(rows.body.results[0]?.status).toBe("completed");
    const report = await api<{ session: ExamSession }>("GET", `/reports/sessions/${sessionId}/`, {
      token: student.access,
    });
    expect(report.body.session.responses).toHaveLength(key.body.length);

    // No attempts left: starting again is refused.
    const again = await api("POST", "/sessions/start/", {
      token: student.access,
      body: { exam: examId },
    });
    expect(again.status).toBe(400);
  });

  it("applies a proctor's pause, resume and terminate to the examinee's session", async () => {
    const student = (await login("student")).body;
    const admin = (await login("admin")).body;
    const mine = await api<Exam[]>("GET", "/exams/mine/", { token: student.access });
    const examId = (mine.body.find((e) => e.title === "Data Structures Midterm") as Exam).id;
    const started = await api<{ session: ExamSession }>("POST", "/sessions/start/", {
      token: student.access,
      body: { exam: examId },
    });
    const id = started.body.session.id;
    await api("POST", `/sessions/${id}/begin/`, { token: student.access });

    const paused = await api<{ status: string }>("POST", `/sessions/${id}/pause/`, {
      token: admin.access,
      body: { reason: "Please look at the screen." },
    });
    expect(paused.body.status).toBe("paused");
    const beat = await api<{ status: string; pause_reason: string }>(
      "POST",
      `/sessions/${id}/heartbeat/`,
      {
        token: student.access,
      },
    );
    expect(beat.body).toMatchObject({
      status: "paused",
      pause_reason: "Please look at the screen.",
    });
    const refused = await api<{ code: string }>("PATCH", `/sessions/${id}/responses/`, {
      token: student.access,
      body: { responses: [{ question_id: 1, answer_text: "x", time_spent: 1 }] },
    });
    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe("session_paused");

    await api("POST", `/sessions/${id}/resume/`, { token: admin.access });
    expect(
      (
        await api<{ status: string }>("POST", `/sessions/${id}/heartbeat/`, {
          token: student.access,
        })
      ).body.status,
    ).toBe("in_progress");

    await api("POST", `/sessions/${id}/terminate/`, { token: admin.access });
    const after = await api<ExamSession>("GET", `/sessions/${id}/`, { token: student.access });
    expect(after.body.status).toBe("terminated");
    const blocked = await api<{ code: string }>("POST", `/sessions/${id}/submit/`, {
      token: student.access,
      body: { responses: [], time_remaining: 0 },
    });
    expect(blocked.body.code).toBe("session_terminated");
  });
});

describe("demo API: data and reports", () => {
  it("seeds a populated, deterministic data set", async () => {
    const admin = (await login("admin")).body;
    const summary = await api<{
      total_sessions: number;
      active_sessions: number;
      terminated_sessions: number;
      flagged_sessions: number;
    }>("GET", "/reports/summary/", { token: admin.access });
    expect(summary.body.total_sessions).toBeGreaterThan(450);
    expect(summary.body.active_sessions).toBeGreaterThanOrEqual(6);
    expect(summary.body.terminated_sessions).toBeGreaterThan(3);
    expect(summary.body.flagged_sessions).toBeGreaterThan(20);

    const first = JSON.stringify(buildSeed(NOW).sessions.slice(0, 40));
    expect(JSON.stringify(buildSeed(NOW).sessions.slice(0, 40))).toBe(first);

    const series = await api<{ sessions: { count: number }[] }>("GET", "/reports/timeseries/", {
      token: admin.access,
    });
    expect(series.body.sessions).toHaveLength(30);
    expect(series.body.sessions.reduce((s, d) => s + d.count, 0)).toBeGreaterThan(100);

    const years = await api<{ years: unknown[] }>("GET", "/reports/school-years/", {
      token: admin.access,
    });
    expect(years.body.years.length).toBeGreaterThanOrEqual(2);
    expect((await api("GET", "/reports/integrity/", { token: admin.access })).status).toBe(200);
    expect((await api("GET", "/reports/integrity/sessions/", { token: admin.access })).status).toBe(
      200,
    );
  });

  it("exports a CSV and a PDF", async () => {
    const admin = (await login("admin")).body;
    const csv = await handleDemoRequest(
      {
        method: "GET",
        url: "/api/reports/export/csv/",
        headers: { Authorization: `Bearer ${admin.access}` },
      },
      getStore(),
      NOW,
    );
    expect(csv.binary?.type).toBe("text/csv");
    expect(String(csv.binary?.data)).toContain("Examinee,Username,Exam");
    const pdf = await handleDemoRequest(
      {
        method: "GET",
        url: "/api/reports/export/pdf/",
        headers: { Authorization: `Bearer ${admin.access}` },
      },
      getStore(),
      NOW,
    );
    expect(String(pdf.binary?.data).startsWith("%PDF-1.4")).toBe(true);
  });

  it("lists, resolves and bulk-resolves alerts", async () => {
    const admin = (await login("admin")).body;
    const open = await api<PaginatedResponse<{ id: string; resolved: boolean }>>(
      "GET",
      "/behavior/alerts/?resolved=false&page_size=100",
      { token: admin.access },
    );
    expect(open.body.count).toBeGreaterThan(3);
    const target = open.body.results[0];
    const resolved = await api<{ resolved: boolean }>(
      "POST",
      `/behavior/alerts/${target?.id}/resolve/`,
      { token: admin.access },
    );
    expect(resolved.body.resolved).toBe(true);
    const all = await api<{ updated: number }>("POST", "/behavior/alerts/resolve_all/", {
      token: admin.access,
      body: {},
    });
    expect(all.body.updated).toBe(open.body.count - 1);
  });
});

describe("demo API: fail closed", () => {
  it("answers an unknown route with a JSON 404, not a network call", async () => {
    const admin = (await login("admin")).body;
    const reply = await api<{ detail: string }>("GET", "/definitely/not/a/route/", {
      token: admin.access,
    });
    expect(reply.status).toBe(404);
    expect(reply.body).toEqual({ detail: NOT_AVAILABLE_DETAIL });
  });

  it("rejects a wrong method on a known route", async () => {
    const admin = (await login("admin")).body;
    expect((await api("DELETE", "/auth/profile/me/", { token: admin.access })).status).toBe(405);
  });
});
