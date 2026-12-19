import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { formatApiError } from "@/core/config/api";
import { dashboardQueries } from "@/features/dashboard/queries/queries";
import {
  DataTablePagination,
  getTotalPages,
} from "@/shared/components/common/data-table-pagination";
import { IconAction } from "@/shared/components/common/icon-action";
import { SectionPanel } from "@/shared/components/layout/section-panel";
import { EmptyState } from "@/shared/components/patterns/empty-state";
import { LoadingState } from "@/shared/components/patterns/loading-state";
import { cn } from "@/shared/components/ui/utils";
import { usePagination } from "@/shared/hooks/use-pagination";
import { Activity, AlertTriangle, Eye, Loader2 } from "@/shared/icons";
import { ApiError } from "@/shared/lib/api-error";

const PAGE_SIZE_OPTIONS = [5, 10, 20] as const;

/**
 * Examinees currently in progress or paused, one server-side page at a time.
 *
 * The list polls, and sessions end while the examiner is looking at it, so the page the
 * examiner is on can stop existing between two polls. When that happens the panel steps
 * back to a page that does exist instead of showing an error.
 */
export function LiveSessionsPanel() {
  const { page, pageSize, setPage, setPageSize } = usePagination(10);
  const sessionsQuery = useQuery(dashboardQueries.liveSessions({ page, page_size: pageSize }));

  const sessions = sessionsQuery.data?.results ?? [];
  const totalCount = sessionsQuery.data?.count ?? 0;
  const loading = sessionsQuery.isLoading;
  // True while another page loads and the previous page's rows are still shown. A background
  // poll is not "switching": the rows stay current, so the pager stays usable.
  const switching = sessionsQuery.isPlaceholderData;
  const error = sessionsQuery.error
    ? formatApiError(sessionsQuery.error, "Could not load live sessions")
    : null;

  const totalPages = getTotalPages(totalCount, pageSize);
  const pastTheEnd = sessionsQuery.data != null && page > totalPages;
  // The server refuses a page past the end (404) and gives no count, so we can't jump to the
  // last page. Step back one page at a time; each step lands nearer the end than page 1 would.
  const pageGone =
    sessionsQuery.error instanceof ApiError && sessionsQuery.error.status === 404 && page > 1;

  useEffect(() => {
    if (pastTheEnd) setPage(totalPages);
    else if (pageGone) setPage((current) => Math.max(1, current - 1));
  }, [pastTheEnd, pageGone, totalPages, setPage]);

  const hasRows = sessions.length > 0;

  return (
    <SectionPanel
      fill
      title="Live sessions"
      description="Examinees currently in progress."
      action={
        switching && hasRows ? (
          <Loader2
            className="mt-1 h-4 w-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none"
            aria-label="Loading"
          />
        ) : undefined
      }
      actionHref="/monitoring"
      actionLabel="Open monitoring"
    >
      {loading || pastTheEnd || pageGone ? (
        <LoadingState label="Loading sessions…" />
      ) : error && !hasRows ? (
        <EmptyState icon={AlertTriangle} title="Couldn't load sessions" description={error} />
      ) : !hasRows ? (
        <EmptyState
          icon={Activity}
          title="No live sessions"
          description="When an examinee starts a monitored exam, their session appears here."
        />
      ) : (
        <div
          aria-busy={switching}
          className={cn(
            "flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 transition-opacity",
            switching && "opacity-60",
          )}
        >
          {sessions.map((s) => {
            const name = s.user_full_name || s.user;
            return (
              <div
                key={s.id}
                className="flex items-center gap-3 rounded-xl bg-card px-3 py-2.5 shadow-sm ring-1 ring-border/50 transition-shadow hover:shadow-md"
              >
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/15 text-sm font-bold text-secondary">
                  {(Array.from(name ?? "")[0] ?? "?").toUpperCase()}
                  <span className="live-dot absolute -right-1 -top-1 !h-2 !w-2" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{name}</p>
                  <p className="truncate text-xs text-muted-foreground">{s.exam_title}</p>
                </div>
                <span
                  className="shrink-0 rounded-full bg-muted px-2 py-0.5 font-mono text-[0.65rem] tabular-nums text-muted-foreground"
                  title="Behavior events"
                >
                  {s.behavior_event_count} ev
                </span>
                <IconAction
                  label="Inspect session"
                  icon={Eye}
                  tone="primary"
                  to={`/monitoring/${s.id}`}
                  className="rounded-full"
                />
              </div>
            );
          })}
        </div>
      )}

      {hasRows && (
        <DataTablePagination
          page={page}
          pageSize={pageSize}
          totalCount={totalCount}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={PAGE_SIZE_OPTIONS}
          loading={switching}
          // On wide screens this panel is a narrow side column, so stack the footer.
          className="xl:flex-col xl:items-start"
        />
      )}
    </SectionPanel>
  );
}
