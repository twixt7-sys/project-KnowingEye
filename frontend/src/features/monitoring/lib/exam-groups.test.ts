import { describe, expect, it } from "vitest";

import type { SessionReportRow } from "@/core/config/api";

import { formatStarted, groupSessionsByExam, parseExamParam } from "./exam-groups";

function row(over: Partial<SessionReportRow>): SessionReportRow {
  return {
    id: "s",
    exam_id: 1,
    exam_title: "Exam",
    user: "u",
    user_full_name: "U",
    status: "in_progress",
    started_at: "2026-10-18T08:00:00Z",
    submitted_at: null,
    percentage_score: null,
    passed: null,
    alert_count: 0,
    unresolved_alert_count: 0,
    behavior_event_count: 0,
    ...over,
  };
}

describe("groupSessionsByExam", () => {
  it("returns nothing when no exam is running", () => {
    expect(groupSessionsByExam([])).toEqual([]);
  });

  it("groups candidates under their exam and counts live, paused and flagged", () => {
    const groups = groupSessionsByExam([
      row({ id: "a", exam_id: 2, exam_title: "Biology", unresolved_alert_count: 3 }),
      row({ id: "b", exam_id: 1, exam_title: "Algebra" }),
      row({ id: "c", exam_id: 2, exam_title: "Biology", status: "paused" }),
      row({ id: "d", exam_id: 2, exam_title: "Biology", unresolved_alert_count: 1 }),
    ]);

    expect(groups.map((g) => g.title)).toEqual(["Algebra", "Biology"]);
    const biology = groups[1];
    expect(biology.sessions.map((s) => s.id)).toEqual(["a", "c", "d"]);
    expect(biology).toMatchObject({ live: 2, paused: 1, flagged: 2, alerts: 4 });
    expect(groups[0]).toMatchObject({ live: 1, paused: 0, flagged: 0, alerts: 0 });
  });

  it("averages only the candidates that have an EBI and finds the earliest start", () => {
    const [group] = groupSessionsByExam([
      row({ id: "a", ebi_average: 80, started_at: "2026-10-18T09:00:00Z" }),
      row({ id: "b", ebi_average: 60, started_at: "2026-10-18T08:30:00Z" }),
      row({ id: "c", ebi_average: null, started_at: "2026-10-18T10:00:00Z" }),
    ]);
    expect(group.avgEbi).toBe(70);
    expect(group.startedAt).toBe("2026-10-18T08:30:00Z");
  });

  it("has no average when nobody has been scored yet", () => {
    const [group] = groupSessionsByExam([row({ ebi_average: null })]);
    expect(group.avgEbi).toBeNull();
  });

  it("keeps a stable title order whatever the alert counts", () => {
    const groups = groupSessionsByExam([
      row({ exam_id: 1, exam_title: "Zoology", unresolved_alert_count: 9 }),
      row({ exam_id: 2, exam_title: "Art", unresolved_alert_count: 0 }),
    ]);
    expect(groups.map((g) => g.title)).toEqual(["Art", "Zoology"]);
  });
});

describe("parseExamParam", () => {
  it("accepts a positive integer id", () => {
    expect(parseExamParam("12")).toBe(12);
  });

  it("rejects anything else", () => {
    for (const bad of [null, "", "abc", "0", "-3", "1.5"]) {
      expect(parseExamParam(bad)).toBeNull();
    }
  });
});

describe("formatStarted", () => {
  // Local-time dates, so the same-day comparison holds in any timezone.
  const now = new Date(2026, 11, 19, 16, 0);
  const at = (y: number, m: number, d: number, h: number, min: number) =>
    new Date(y, m, d, h, min).toISOString();
  const timeOf = (iso: string) =>
    new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  it("shows only the time for a session that started today", () => {
    const iso = at(2026, 11, 19, 7, 26);
    expect(formatStarted(iso, now)).toBe(timeOf(iso));
  });

  it("adds the date for a session left open from an earlier day", () => {
    const iso = at(2026, 11, 18, 19, 26);
    const out = formatStarted(iso, now) ?? "";
    expect(out).toContain("Dec");
    expect(out).toContain("18");
    expect(out).toContain(timeOf(iso));
    expect(out).not.toContain("2026");
  });

  it("adds the year too when it started in an earlier year", () => {
    expect(formatStarted(at(2025, 11, 30, 9, 5), now)).toContain("2025");
  });

  it("returns null for a missing or unreadable timestamp", () => {
    expect(formatStarted(null, now)).toBeNull();
    expect(formatStarted("not a date", now)).toBeNull();
  });
});
