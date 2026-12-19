import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchLiveSessions } from "@/features/dashboard/api/dashboard-api";
import { LiveSessionsPanel } from "@/features/dashboard/components/live-sessions-panel";
import { ApiError } from "@/shared/lib/api-error";

vi.mock("@/features/dashboard/api/dashboard-api", () => ({
  fetchCategories: vi.fn(async () => []),
  fetchDepartments: vi.fn(async () => []),
  fetchMyExams: vi.fn(async () => []),
  fetchCompletedSessions: vi.fn(),
  fetchLiveSessions: vi.fn(),
}));

const fetchLive = vi.mocked(fetchLiveSessions);

type Row = {
  id: string;
  user: string;
  user_full_name: string;
  exam_title: string;
  behavior_event_count: number;
};

/** A fake server holding `total` live sessions, paged the way DRF pages them. */
function serve(total: number) {
  const all: Row[] = Array.from({ length: total }, (_, i) => ({
    id: `s${i + 1}`,
    user: `user${i + 1}`,
    user_full_name: `Examinee ${i + 1}`,
    exam_title: "Entrance Exam",
    behavior_event_count: i,
  }));
  const state = { total };
  fetchLive.mockImplementation((async ({
    page,
    page_size,
  }: { page: number; page_size: number }) => {
    const rows = all.slice(0, state.total);
    const start = (page - 1) * page_size;
    if (start >= rows.length && page > 1) throw new ApiError(404, { detail: "Invalid page." });
    return {
      count: rows.length,
      next: null,
      previous: null,
      results: rows.slice(start, start + page_size),
    };
  }) as never);
  return state;
}

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LiveSessionsPanel />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup);

describe("LiveSessionsPanel", () => {
  it("asks the server for the first page and shows its rows with the total", async () => {
    serve(25);
    renderPanel();

    expect(await screen.findByText("Examinee 1")).toBeInTheDocument();
    expect(screen.getByText("Examinee 10")).toBeInTheDocument();
    expect(screen.queryByText("Examinee 11")).not.toBeInTheDocument();
    expect(screen.getByText("Showing 1–10 of 25")).toBeInTheDocument();
    expect(fetchLive).toHaveBeenCalledWith({ page: 1, page_size: 10 });
  });

  it("fetches the next page from the server when asked", async () => {
    serve(25);
    renderPanel();
    await screen.findByText("Examinee 1");

    fireEvent.click(screen.getByRole("link", { name: "Go to next page" }));

    expect(await screen.findByText("Examinee 11")).toBeInTheDocument();
    expect(screen.queryByText("Examinee 1")).not.toBeInTheDocument();
    expect(fetchLive).toHaveBeenLastCalledWith({ page: 2, page_size: 10 });
    expect(screen.getByText("Showing 11–20 of 25")).toBeInTheDocument();
  });

  it("refetches page 1 with the new size when rows per page changes", async () => {
    serve(25);
    renderPanel();
    await screen.findByText("Examinee 1");
    fireEvent.click(screen.getByRole("link", { name: "Go to next page" }));
    await screen.findByText("Examinee 11");

    fireEvent.change(screen.getByLabelText("Rows"), { target: { value: "5" } });

    await waitFor(() => expect(fetchLive).toHaveBeenLastCalledWith({ page: 1, page_size: 5 }));
    expect(await screen.findByText("Showing 1–5 of 25")).toBeInTheDocument();
  });

  it("falls back to a page that exists when sessions end under the examiner", async () => {
    const server = serve(25);
    const client = renderPanel();
    await screen.findByText("Examinee 1");
    fireEvent.click(screen.getByRole("link", { name: "3" }));
    await screen.findByText("Showing 21–25 of 25");

    // Most of the exams finish: page 3 no longer exists, and the next poll finds out.
    server.total = 4;
    await client.invalidateQueries();

    // Page 1 may flash its cached rows first; the settled state is the 4 that are left.
    expect(await screen.findByText("Showing 1–4 of 4")).toBeInTheDocument();
    expect(screen.queryByText("Examinee 5")).not.toBeInTheDocument();
    expect(screen.queryByText("Couldn't load sessions")).not.toBeInTheDocument();
  });

  it("steps back to the last page that exists, not to page 1, when a later page ends", async () => {
    const server = serve(25);
    const client = renderPanel();
    await screen.findByText("Examinee 1");
    fireEvent.click(screen.getByRole("link", { name: "3" }));
    await screen.findByText("Showing 21–25 of 25");

    // 14 left: page 3 is gone (404), page 2 still holds the last four.
    server.total = 14;
    await client.invalidateQueries();

    expect(await screen.findByText("Showing 11–14 of 14")).toBeInTheDocument();
    expect(screen.getByText("Examinee 14")).toBeInTheDocument();
  });

  it("shows the first letter of a name that starts with an emoji", async () => {
    fetchLive.mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: "s1",
          user: "zed",
          user_full_name: "\u{1F642} Zed",
          exam_title: "Entrance Exam",
          behavior_event_count: 0,
        },
      ],
    } as never);
    renderPanel();

    // A lone surrogate half would render as a replacement glyph instead.
    expect(await screen.findByText("\u{1F642}")).toBeInTheDocument();
  });

  it("says there are no live sessions, without a pager, when none are in progress", async () => {
    serve(0);
    renderPanel();

    expect(await screen.findByRole("heading", { name: "No live sessions" })).toBeInTheDocument();
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument();
  });

  it("shows an error, not 'No live sessions', when the first load fails", async () => {
    fetchLive.mockRejectedValue(new ApiError(500, { detail: "boom" }));
    renderPanel();

    expect(
      await screen.findByRole("heading", { name: "Couldn't load sessions" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("No live sessions")).not.toBeInTheDocument();
  });
});
