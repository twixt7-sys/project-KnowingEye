import { useQuery } from "@tanstack/react-query";

import { ApiError, formatApiError } from "@/core/config/api";
import { dashboardQueries } from "@/features/dashboard/queries/queries";

/**
 * Admin dashboard feature hook: aggregates KPIs, exams and unresolved alerts
 * (Objective 6: administrative dashboard). Live sessions are paged separately;
 * see `dashboardQueries.liveSessions`.
 */
export function useDashboard(pollMs = 30_000) {
  const query = useQuery({
    ...dashboardQueries.examiner(),
    refetchInterval: pollMs > 0 ? pollMs : false,
  });

  return {
    summary: query.data?.summary ?? null,
    exams: query.data?.exams ?? [],
    recentAlerts: query.data?.recentAlerts ?? [],
    loading: query.isLoading,
    error:
      query.error instanceof ApiError
        ? query.error.detail()
        : query.error
          ? formatApiError(query.error)
          : null,
    reload: query.refetch,
  };
}
