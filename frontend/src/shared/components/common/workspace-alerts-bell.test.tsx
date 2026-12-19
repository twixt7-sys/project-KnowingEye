import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type AlertRow, ApiError, apiClient } from "@/core/config/api";

import { WorkspaceAlertsBell } from "./workspace-alerts-bell";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/core/config/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/core/config/api")>();
  return {
    ...actual,
    apiClient: { listAlerts: vi.fn(), getSessionReport: vi.fn(), resolveAlert: vi.fn() },
  };
});

import { toast } from "sonner";

const alert = (over: Partial<AlertRow>): AlertRow => ({
  id: "a1",
  session: "s1",
  session_user: "Ada Lovelace",
  exam_title: "Algebra",
  alert_type: "face_missing",
  severity: "high",
  message: "",
  metric_pct: null,
  resolved: false,
  created_at: "2026-01-01T00:00:00Z",
  ...over,
});

const A1 = alert({});
const A2 = alert({ id: "a2", session: "s2", session_user: "Grace Hopper" });

const report = (status: string, alerts: AlertRow[]) =>
  ({ session: { status }, alerts }) as unknown as Awaited<
    ReturnType<typeof apiClient.getSessionReport>
  >;

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

// toHaveTextContent(string) is a substring match; pin the whole pathname instead.
const expectPath = (path: string) => expect(screen.getByTestId("where").textContent).toBe(path);

async function renderBell(rows: AlertRow[] = [A1, A2]) {
  vi.mocked(apiClient.listAlerts).mockResolvedValue(rows);
  render(
    <MemoryRouter initialEntries={["/home"]}>
      <WorkspaceAlertsBell />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole("button", { name: /Notifications, \d+ unresolved/ });
  fireEvent.click(screen.getByRole("button", { name: /^Notifications/ }));
}

const row = (name: string) => screen.getByRole("button", { name: new RegExp(name) });

describe("WorkspaceAlertsBell rows", () => {
  beforeEach(() => {
    vi.mocked(apiClient.getSessionReport).mockResolvedValue(report("in_progress", [A1, A2]));
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("names each row after the examinee, alert type and exam", async () => {
    await renderBell();
    expect(row("Ada Lovelace, face_missing, Algebra")).toBeInTheDocument();
  });

  it("opens that examinee's live session and closes the panel", async () => {
    await renderBell();
    fireEvent.click(row("Grace Hopper"));

    await waitFor(() => expectPath("/monitoring/s2"));
    expect(apiClient.getSessionReport).toHaveBeenCalledWith("s2");
    expect(screen.queryByText("Alerts")).not.toBeInTheDocument();
    expect(toast.info).not.toHaveBeenCalled();
  });

  // jsdom does not turn Enter/Space into a click, so assert what the browser's native
  // behaviour depends on: a real, focusable, non-submitting button (also checked in-browser).
  it("keeps each row's content phrasing-only, as HTML requires inside a button", async () => {
    await renderBell();
    expect(
      row("Ada Lovelace").querySelectorAll("div, p, ul, ol, h1, h2, h3, h4, h5, h6"),
    ).toHaveLength(0);
  });

  it("renders each row as a native focusable button", async () => {
    await renderBell();
    const el = row("Ada Lovelace");
    expect(el.tagName).toBe("BUTTON");
    expect(el).toHaveAttribute("type", "button");
    expect(el).not.toHaveAttribute("tabindex", "-1");
    el.focus();
    expect(el).toHaveFocus();
  });

  it.each([
    ["the session is gone (404)", () => Promise.reject(new ApiError(404, { detail: "nope" }))],
    ["the session already ended", () => Promise.resolve(report("terminated", [A1]))],
    [
      "the alert was resolved meanwhile",
      () => Promise.resolve(report("in_progress", [{ ...A1, resolved: true }])),
    ],
    ["the alert no longer exists", () => Promise.resolve(report("in_progress", []))],
  ])("removes the row, updates the badge and does not navigate when %s", async (_n, reply) => {
    vi.mocked(apiClient.getSessionReport).mockImplementation(reply);
    await renderBell();
    fireEvent.click(row("Ada Lovelace"));

    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith("Alert removed: Ada Lovelace is no longer available"),
    );
    expect(screen.queryByRole("button", { name: /Ada Lovelace/ })).not.toBeInTheDocument();
    expect(row("Grace Hopper")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Notifications, 1 unresolved" })).toBeInTheDocument();
    expectPath("/home");
  });

  it.each([
    ["a server error", new ApiError(500, null)],
    ["a forbidden response", new ApiError(403, null)],
    ["a network failure", new TypeError("Failed to fetch")],
  ])("keeps the row and shows an error on %s", async (_n, err) => {
    vi.mocked(apiClient.getSessionReport).mockRejectedValue(err);
    await renderBell();
    fireEvent.click(row("Ada Lovelace"));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Ada Lovelace"));
    expect(toast.info).not.toHaveBeenCalled();
    expect(row("Ada Lovelace")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Notifications, 2 unresolved" })).toBeInTheDocument();
    expectPath("/home");
  });
});

describe("WorkspaceAlertsBell clear all", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  const clearButton = () => screen.getByRole("button", { name: /^Clear all/ });

  it("resolves every listed alert, empties the panel and resets the badge", async () => {
    vi.mocked(apiClient.resolveAlert).mockResolvedValue(A1);
    await renderBell();
    fireEvent.click(clearButton());

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Cleared 2 alerts"));
    expect(apiClient.resolveAlert).toHaveBeenCalledTimes(2);
    expect(apiClient.resolveAlert).toHaveBeenCalledWith("a1");
    expect(apiClient.resolveAlert).toHaveBeenCalledWith("a2");
    expect(screen.getByText("No unresolved alerts.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Clear all/ })).not.toBeInTheDocument();
  });

  it("keeps the alerts that failed to resolve and reports the failure", async () => {
    vi.mocked(apiClient.resolveAlert).mockImplementation((id: string) =>
      id === "a1" ? Promise.resolve(A1) : Promise.reject(new ApiError(403, null)),
    );
    await renderBell();
    fireEvent.click(clearButton());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Couldn't clear 1 of 2")),
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Ada Lovelace/ })).not.toBeInTheDocument();
    expect(row("Grace Hopper")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Notifications, 1 unresolved" })).toBeInTheDocument();
    expect(clearButton()).toBeEnabled();
  });

  it("treats an already-deleted alert (404) as cleared", async () => {
    vi.mocked(apiClient.resolveAlert).mockRejectedValue(new ApiError(404, null));
    await renderBell();
    fireEvent.click(clearButton());

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Cleared 2 alerts"));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("disables the button and rows while clearing, and ignores a second click", async () => {
    let release!: () => void;
    vi.mocked(apiClient.resolveAlert).mockImplementation(
      () =>
        new Promise<AlertRow>((resolve) => {
          release = () => resolve(A1);
        }),
    );
    await renderBell();
    fireEvent.click(clearButton());

    await waitFor(() => expect(clearButton()).toBeDisabled());
    fireEvent.click(clearButton());
    expect(row("Ada Lovelace")).toBeDisabled();
    expect(apiClient.resolveAlert).toHaveBeenCalledTimes(2);

    await act(async () => release());
  });

  it("does not show the button when there are no alerts", async () => {
    vi.mocked(apiClient.listAlerts).mockResolvedValue([]);
    render(
      <MemoryRouter>
        <WorkspaceAlertsBell />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Notifications/ }));
    await screen.findByText("No unresolved alerts.");
    expect(screen.queryByRole("button", { name: /^Clear all/ })).not.toBeInTheDocument();
  });
});

describe("WorkspaceAlertsBell loading indicator", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("stays on while a newer refresh is pending after an older one settles", async () => {
    const releases: Array<(rows: AlertRow[]) => void> = [];
    vi.mocked(apiClient.listAlerts).mockImplementation(
      () => new Promise<AlertRow[]>((resolve) => releases.push(resolve)),
    );
    render(
      <MemoryRouter>
        <WorkspaceAlertsBell />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Notifications/ })); // 2nd refresh
    await waitFor(() => expect(releases).toHaveLength(2));
    const spinner = () => document.querySelector("svg.animate-spin");
    expect(spinner()).not.toBeNull();

    await act(async () => releases[0]([A1])); // older refresh settles, newer still pending
    expect(spinner()).not.toBeNull();

    await act(async () => releases[1]([A1, A2])); // latest settles
    expect(spinner()).toBeNull();
  });
});

describe("WorkspaceAlertsBell polling", () => {
  // The 30 s interval is created on mount, so timers must be faked before rendering.
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.clearAllMocks();
  });

  it("does not bring back a removed alert on the next poll, even if the server still lists it", async () => {
    vi.mocked(apiClient.getSessionReport).mockRejectedValue(new ApiError(404, null));
    await renderBell();
    fireEvent.click(row("Ada Lovelace"));
    await waitFor(() => expect(toast.info).toHaveBeenCalled());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(apiClient.listAlerts).toHaveBeenCalledTimes(3); // mount, panel open, poll
    expect(screen.queryByRole("button", { name: /Ada Lovelace/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Notifications, 1 unresolved" })).toBeInTheDocument();
  });

  it("does not duplicate an alert removed while a refresh was in flight", async () => {
    vi.mocked(apiClient.getSessionReport).mockRejectedValue(new ApiError(404, null));
    await renderBell();

    // A refresh that started before the removal and answers after it.
    let release!: (rows: AlertRow[]) => void;
    vi.mocked(apiClient.listAlerts).mockReturnValueOnce(
      new Promise<AlertRow[]>((resolve) => {
        release = resolve;
      }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });

    fireEvent.click(row("Ada Lovelace"));
    await waitFor(() => expect(toast.info).toHaveBeenCalled());
    await act(async () => release([A1, A2]));

    expect(screen.queryAllByRole("button", { name: /Ada Lovelace/ })).toHaveLength(0);
    expect(row("Grace Hopper")).toBeInTheDocument();
  });

  it("ignores an older refresh that resolves after a newer one", async () => {
    vi.mocked(apiClient.getSessionReport).mockRejectedValue(new ApiError(404, null));
    await renderBell();
    fireEvent.click(row("Ada Lovelace"));
    await waitFor(() => expect(toast.info).toHaveBeenCalled());

    // Older refresh (still lists A1) is slow; a newer one (server dropped A1) answers first.
    let releaseOld!: (rows: AlertRow[]) => void;
    vi.mocked(apiClient.listAlerts)
      .mockReturnValueOnce(
        new Promise<AlertRow[]>((resolve) => {
          releaseOld = resolve;
        }),
      )
      .mockResolvedValueOnce([A2]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000); // older refresh starts
      await vi.advanceTimersByTimeAsync(30_000); // newer refresh starts and resolves
    });
    await act(async () => releaseOld([A1, A2]));

    expect(screen.queryAllByRole("button", { name: /Ada Lovelace/ })).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Notifications, 1 unresolved" })).toBeInTheDocument();
  });

  it("forgets a removal once the server stops returning the alert", async () => {
    vi.mocked(apiClient.getSessionReport).mockRejectedValue(new ApiError(404, null));
    await renderBell();
    fireEvent.click(row("Ada Lovelace"));
    await waitFor(() => expect(toast.info).toHaveBeenCalled());

    vi.mocked(apiClient.listAlerts).mockResolvedValue([A2]); // server confirms it is gone
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    // The suppression was dropped, so the same id is shown again if the server returns it.
    vi.mocked(apiClient.listAlerts).mockResolvedValue([A1, A2]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(row("Ada Lovelace")).toBeInTheDocument();
  });
});
