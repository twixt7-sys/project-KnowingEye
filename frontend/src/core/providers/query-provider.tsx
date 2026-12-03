import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { formatApiError } from "@/core/config/api";
import { DEMO_MODE } from "@/core/config/env";

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Demo builds hold every change in memory (a reload resets it), so lists must refetch on
            // each visit for a newly created exam or session to show up straight away.
            staleTime: DEMO_MODE ? 0 : 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
          mutations: {
            onError: (error) => {
              toast.error(formatApiError(error));
            },
          },
        },
      }),
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
