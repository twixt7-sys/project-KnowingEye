import "./core/theme/bootstrap";
import { RouterProvider } from "react-router";
import { AuthProvider } from "./core/providers/auth-provider";
import { QueryProvider } from "./core/providers/query-provider";
import { router } from "./core/router";
import { ThemeProvider } from "./core/theme";
import { ConfirmProvider } from "./shared/components/common/confirm-dialog";
import { ErrorBoundary } from "./shared/components/common/error-boundary";
import { ProcessingOverlay } from "./shared/components/common/processing-overlay";
import { Toaster } from "./shared/components/ui/sonner";

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <QueryProvider>
          <AuthProvider>
            <ConfirmProvider>
              <RouterProvider router={router} />
            </ConfirmProvider>
            <ProcessingOverlay />
            <Toaster />
          </AuthProvider>
        </QueryProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
