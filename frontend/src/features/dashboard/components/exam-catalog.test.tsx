import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Exam } from "@/core/config/api";
import { ExamCatalog, type ExamCatalogView } from "@/features/dashboard/components/exam-catalog";
import { archiveExam, unarchiveExam } from "@/features/exams/api/exam-api";

vi.mock("@/core/providers/auth-provider", () => ({
  useAuth: () => ({ user: { id: 1 }, can: () => true }),
}));
vi.mock("@/shared/components/common/confirm-dialog", () => ({
  useConfirm: () => async () => true,
}));
vi.mock("@/features/dashboard/api/dashboard-api", () => ({
  fetchCategories: vi.fn(async () => []),
  fetchDepartments: vi.fn(async () => []),
  fetchMyExams: vi.fn(async () => []),
  fetchCompletedSessions: vi.fn(),
}));
vi.mock("@/features/exams/api/exam-api", () => ({
  archiveExam: vi.fn(async () => undefined),
  unarchiveExam: vi.fn(async () => undefined),
  publishExam: vi.fn(async () => undefined),
  unpublishExam: vi.fn(async () => undefined),
  deleteExam: vi.fn(async () => undefined),
}));

function exam(id: number, over: Partial<Exam> = {}): Exam {
  return {
    id,
    title: `Exam ${id}`,
    exam_code: `ENT-2026-${id}`,
    status: "draft",
    total_questions: 5,
    duration_minutes: 30,
    created_at: `2026-09-0${id}T00:00:00Z`,
    created_by: 1,
    category: null,
    ...over,
  } as Exam;
}

type Props = Partial<React.ComponentProps<typeof ExamCatalog>>;

function renderCatalog(view: ExamCatalogView, props: Props = {}) {
  const onRetry = vi.fn();
  const onCreate = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (ui: ReactNode) => (
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
  render(
    wrap(
      <ExamCatalog
        view={view}
        exams={[]}
        loading={false}
        error={null}
        onRetry={onRetry}
        onCreate={onCreate}
        {...props}
      />,
    ),
  );
  return { onRetry, onCreate, client };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup); // vitest `globals` is off, so RTL does not auto-clean

describe("ExamCatalog loading and error states", () => {
  it("shows a spinner, not 'No exams available', while the exams are loading", () => {
    renderCatalog("active", { loading: true });

    expect(screen.getByText("Loading exams…")).toBeInTheDocument();
    expect(screen.queryByText("No exams available")).not.toBeInTheDocument();
  });

  it("says 'No exams available' only once loading has finished with nothing returned", () => {
    renderCatalog("active");

    expect(screen.getByRole("heading", { name: "No exams available" })).toBeInTheDocument();
  });

  it("offers to create an exam from the empty state", () => {
    const { onCreate } = renderCatalog("active");

    fireEvent.click(screen.getByRole("button", { name: /create exam/i }));

    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it("shows an error with a retry, never 'No exams available', when the load failed", () => {
    const { onRetry } = renderCatalog("active", { error: "Could not load exams" });

    expect(screen.getByRole("heading", { name: "Couldn't load exams" })).toBeInTheDocument();
    expect(screen.queryByText("No exams available")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("keeps the exams on screen and warns when a background refresh fails", () => {
    renderCatalog("active", { exams: [exam(1)], error: "Network down" });

    expect(screen.getByText("Exam 1")).toBeInTheDocument();
    expect(screen.getByText("Network down")).toBeInTheDocument();
  });
});

describe("ExamCatalog active vs archived pages", () => {
  const exams = [
    exam(1, { status: "draft" }),
    exam(2, { status: "active" }),
    exam(3, { status: "archived" }),
  ];

  it("keeps archived exams off the active page and links to the archive with a count", () => {
    renderCatalog("active", { exams });

    expect(screen.getByText("Exam 1")).toBeInTheDocument();
    expect(screen.getByText("Exam 2")).toBeInTheDocument();
    expect(screen.queryByText("Exam 3")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Archived exams (1)" })).toHaveAttribute(
      "href",
      "/examiner/archived",
    );
  });

  it("labels a published exam as published, not 'active'", () => {
    renderCatalog("active", { exams: [exam(2, { status: "active" })] });

    const card = within(screen.getByRole("article"));
    expect(card.getByText("published")).toBeInTheDocument();
    expect(card.queryByText("active")).not.toBeInTheDocument();
  });

  it("lists only archived exams on the archive page", () => {
    renderCatalog("archived", { exams });

    expect(screen.getByText("Exam 3")).toBeInTheDocument();
    expect(screen.queryByText("Exam 1")).not.toBeInTheDocument();
    expect(screen.queryByText("Exam 2")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Active exams" })).toHaveAttribute("href", "/examiner");
  });

  it("shows an archive-specific empty state when nothing is archived", () => {
    renderCatalog("archived", { exams: [exam(1)] });

    expect(screen.getByRole("heading", { name: "No archived exams" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /create exam/i })).not.toBeInTheDocument();
  });

  it("archives an exam and refreshes the dashboard lists", async () => {
    const { client } = renderCatalog("active", { exams: [exam(1)] });
    const invalidate = vi.spyOn(client, "invalidateQueries");

    fireEvent.click(screen.getByRole("button", { name: "Archive" }));

    await waitFor(() => expect(archiveExam).toHaveBeenCalledWith(1));
    await waitFor(() => expect(invalidate).toHaveBeenCalled());
  });

  it("unarchives an exam from the archive page", async () => {
    renderCatalog("archived", { exams: [exam(3, { status: "archived" })] });

    fireEvent.click(screen.getByRole("button", { name: "Unarchive" }));

    await waitFor(() => expect(unarchiveExam).toHaveBeenCalledWith(3));
  });
});

describe("ExamCatalog filters", () => {
  it("tells the user nothing matches, and clears the search", async () => {
    renderCatalog("active", { exams: [exam(1)] });

    fireEvent.change(screen.getByPlaceholderText(/search by title or code/i), {
      target: { value: "zzz" },
    });

    expect(
      await screen.findByRole("heading", { name: "No exams match your filters" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByText("Exam 1")).toBeInTheDocument();
  });
});

describe("ExamCatalog pagination", () => {
  // Fifteen drafts, newest first by default: "Exam 15" ... "Exam 1".
  const many = Array.from({ length: 15 }, (_, i) =>
    exam(i + 1, { created_at: `2026-09-${String(i + 1).padStart(2, "0")}T00:00:00Z` }),
  );

  function renderMutable(initial: Exam[]) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ui = (exams: Exam[]) => (
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ExamCatalog view="active" exams={exams} loading={false} error={null} onRetry={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>
    );
    const utils = render(ui(initial));
    return { setExams: (exams: Exam[]) => utils.rerender(ui(exams)) };
  }

  it("shows one page of cards and the range being shown", () => {
    renderCatalog("active", { exams: many });

    expect(screen.getAllByRole("article")).toHaveLength(6);
    expect(screen.getByText("Exam 15")).toBeInTheDocument();
    expect(screen.queryByText("Exam 9")).not.toBeInTheDocument();
    expect(screen.getByText("Showing 1–6 of 15")).toBeInTheDocument();
  });

  it("moves to the next page and back", () => {
    renderCatalog("active", { exams: many });

    fireEvent.click(screen.getByRole("link", { name: "Go to next page" }));
    expect(screen.getByText("Exam 9")).toBeInTheDocument();
    expect(screen.queryByText("Exam 15")).not.toBeInTheDocument();
    expect(screen.getByText("Showing 7–12 of 15")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Go to previous page" }));
    expect(screen.getByText("Exam 15")).toBeInTheDocument();
  });

  it("shows the short last page", () => {
    renderCatalog("active", { exams: many });

    fireEvent.click(screen.getByRole("link", { name: "3" }));
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(screen.getByText("Showing 13–15 of 15")).toBeInTheDocument();
  });

  it("returns to page 1 when a search narrows the list", async () => {
    renderCatalog("active", { exams: many });
    fireEvent.click(screen.getByRole("link", { name: "Go to next page" }));
    expect(screen.queryByText("Exam 15")).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Search by title or code…"), {
      target: { value: "Exam 1" },
    });

    // "Exam 1" matches 1 and 10-15: seven exams, so page 1 holds six of them.
    await waitFor(() => expect(screen.getByText("Showing 1–6 of 7")).toBeInTheDocument());
    expect(screen.getByText("Exam 15")).toBeInTheDocument();
  });

  it("changes how many cards a page holds and returns to page 1", () => {
    renderCatalog("active", { exams: many });
    fireEvent.click(screen.getByRole("link", { name: "Go to next page" }));

    fireEvent.change(screen.getByLabelText("Rows"), { target: { value: "12" } });

    expect(screen.getAllByRole("article")).toHaveLength(12);
    expect(screen.getByText("Showing 1–12 of 15")).toBeInTheDocument();
  });

  it("steps back when the exams on the last page go away", () => {
    const { setExams } = renderMutable(many);
    fireEvent.click(screen.getByRole("link", { name: "3" }));
    expect(screen.getByText("Showing 13–15 of 15")).toBeInTheDocument();

    // Archiving or deleting the last three leaves page 3 past the end.
    setExams(many.slice(3));

    expect(screen.getByText("Showing 7–12 of 12")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(6);
  });

  it("has no pager when there is nothing to page", () => {
    renderCatalog("active");

    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Rows")).not.toBeInTheDocument();
  });
});
