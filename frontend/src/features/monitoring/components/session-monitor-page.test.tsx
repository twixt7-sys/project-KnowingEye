import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/core/config/api";
import { fetchSessionReport } from "@/features/monitoring/api/monitoring-api";

import { SessionMonitorPage } from "./session-monitor-page";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/core/providers/auth-provider", () => ({ useAuth: () => ({ can: () => true }) }));
vi.mock("@/features/monitoring/api/monitoring-api", () => ({
  fetchSessionReport: vi.fn(),
  fetchSessionSnapshots: vi.fn().mockResolvedValue([]),
  resolveAlertsBulk: vi.fn(),
  terminateSession: vi.fn(),
}));
vi.mock("@/features/monitoring/hooks/use-session-observer", () => ({
  useSessionObserver: () => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    status: "idle",
    alerts: [],
    analysis: null,
    snapshot: null,
    sessionState: null,
  }),
}));
vi.mock("@/features/monitoring/components/session-evidence-panel", () => ({
  SessionEvidencePanel: () => null,
}));
vi.mock("@/shared/components/common/confirm-dialog", () => ({ useConfirm: () => vi.fn() }));
vi.mock("@/shared/components/layout/page-shell", () => ({
  PageShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { toast } from "sonner";

function renderAt(path: string) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/monitoring" element={<p>overview</p>} />
          <Route path="/monitoring/:sessionId" element={<SessionMonitorPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("SessionMonitorPage unavailable session", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("tells the user and returns to the overview when the session does not exist", async () => {
    vi.mocked(fetchSessionReport).mockRejectedValue(
      new ApiError(404, { detail: "Session not found." }),
    );
    renderAt("/monitoring/gone-id");

    await waitFor(() => expect(screen.getByText("overview")).toBeInTheDocument());
    expect(toast.info).toHaveBeenCalledWith("That session is no longer available");
    expect(fetchSessionReport).toHaveBeenCalledTimes(1); // no retry on 404
  });

  it("stays on the page for other errors", async () => {
    vi.mocked(fetchSessionReport).mockRejectedValue(new ApiError(500, null));
    renderAt("/monitoring/s1");

    await waitFor(() => expect(fetchSessionReport).toHaveBeenCalledTimes(2), { timeout: 3000 }); // one retry, ~1 s backoff
    expect(screen.queryByText("overview")).not.toBeInTheDocument();
    expect(toast.info).not.toHaveBeenCalled();
  });
});
