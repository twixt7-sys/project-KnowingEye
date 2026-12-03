import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/lib/api-error";
import { ExamSetupPage } from "./exam-setup-page";

const api = vi.hoisted(() => ({
  getExam: vi.fn(),
  startExamSession: vi.fn(),
  listSessions: vi.fn(),
}));

vi.mock("@/core/config/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/core/config/api")>()),
  apiClient: api,
}));

// The camera/websocket hook is not under test here.
vi.mock("@/shared/hooks/use-monitoring", () => ({
  useMonitoring: () => ({
    status: "idle",
    videoRef: { current: null },
    analysis: null,
    start: vi.fn(),
    stop: vi.fn(),
  }),
}));

afterEach(cleanup); // vitest `globals` is off, so RTL does not auto-clean

const exam = { id: 5, title: "Midterm", monitoring_enabled: true };
const ACTIVE_ERROR = new ApiError(400, {
  exam: ["You already have an active session for this exam (ID: 9)."],
});

/** Stands in for the exam page and reports whether it was handed a session in navigation state. */
function ExamPageProbe() {
  const state = useLocation().state as { session?: unknown } | null;
  return <p>{state?.session ? "Exam page with state" : "Exam page without state"}</p>;
}

function renderSetup() {
  return render(
    <MemoryRouter initialEntries={["/examinee/exam/5/setup"]}>
      <Routes>
        <Route path="/examinee/exam/:examId/setup" element={<ExamSetupPage />} />
        <Route path="/examinee/exam/:examId" element={<ExamPageProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ExamSetupPage - starting an exam that is already running", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getExam.mockResolvedValue(exam);
  });

  it("resumes the running session instead of showing the server's refusal", async () => {
    api.startExamSession.mockRejectedValue(ACTIVE_ERROR);
    api.listSessions.mockImplementation(async ({ status }: { status: string }) =>
      status === "in_progress" ? [{ id: 9, status: "in_progress" }] : [],
    );

    renderSetup();

    // No session state: the list returns summaries without questions, so the exam page must
    // fetch the full session itself.
    expect(await screen.findByText("Exam page without state")).toBeInTheDocument();
    expect(screen.queryByText(/already have an active session/i)).not.toBeInTheDocument();
  });

  it("resumes a paused session the same way", async () => {
    api.startExamSession.mockRejectedValue(ACTIVE_ERROR);
    api.listSessions.mockImplementation(async ({ status }: { status: string }) =>
      status === "paused" ? [{ id: 9, status: "paused" }] : [],
    );

    renderSetup();

    expect(await screen.findByText("Exam page without state")).toBeInTheDocument();
  });

  it("passes the full session along when starting returns one already in progress", async () => {
    api.startExamSession.mockResolvedValue({
      id: 9,
      status: "in_progress",
      exam: { questions: [] },
    });

    renderSetup();

    expect(await screen.findByText("Exam page with state")).toBeInTheDocument();
  });

  it("still reports the error when there is no running session to resume", async () => {
    api.startExamSession.mockRejectedValue(new ApiError(400, { exam: ["This exam is closed."] }));
    api.listSessions.mockResolvedValue([]);

    renderSetup();

    await waitFor(() => expect(screen.getByText(/this exam is closed/i)).toBeInTheDocument());
    expect(screen.queryByText(/Exam page/)).not.toBeInTheDocument();
  });
});
