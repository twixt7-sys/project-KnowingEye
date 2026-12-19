import { useQuery } from "@tanstack/react-query";

import { ApiError, formatApiError } from "@/core/config/api";
import { dashboardQueries } from "@/features/dashboard/queries/queries";

/**
 * Admin dashboard feature hook: aggregates KPIs and exams (Objective 6:
 * administrative dashboard). Each part loads independently, so `exams` is usable
 * before `summary` arrives. Live sessions are paged separately; see
 * `dashboardQueries.liveSessions`.
 */
export function useDashboard(pollMs = 30_000) {
  const refetchInterval = pollMs > 0 ? pollMs : false;
  const summary = useQuery({ ...dashboardQueries.examinerSummary(), refetchInterval });
  const exams = useQuery({ ...dashboardQueries.examinerExams(), refetchInterval });

  const failure = summary.error ?? exams.error;

  return {
    summary: summary.data ?? null,
    exams: exams.data ?? [],
    loading: summary.isLoading || exams.isLoading,
    error:
      failure instanceof ApiError ? failure.detail() : failure ? formatApiError(failure) : null,
    reload: async () => {
      await Promise.all([summary.refetch(), exams.refetch()]);
    },
  };
}
