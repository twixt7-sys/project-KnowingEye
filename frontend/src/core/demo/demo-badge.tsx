import { useLocation } from "react-router";
import { getLayoutMode } from "../config/layout-mode";
import { useAuth } from "../providers/auth-provider";

/**
 * A small fixed pill that says this build runs on sample data. Demo mode only.
 * Non-interactive, hidden in print, and below dialogs, the exam header and the
 * navigation chrome; on phones the examinee workspace has a bottom nav, so the
 * pill sits above it there.
 */
export function DemoBadge() {
  const { pathname } = useLocation();
  const { isAuthenticated, isStaff, isStudent } = useAuth();
  const aboveBottomNav =
    getLayoutMode(pathname, { isAuthenticated, isStaff, isStudent }) === "examinee";
  return (
    <div
      role="note"
      data-testid="demo-badge"
      className={`pointer-events-none fixed bottom-3 left-1/2 z-[25] flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 select-none items-center gap-2 rounded-full border border-border bg-card/90 px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur print:hidden ${
        aboveBottomNav
          ? "max-lg:bottom-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom,0px)+0.5rem)]"
          : ""
      }`}
    >
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-status-watch" />
      <span className="truncate">Demo - sample data, nothing is saved</span>
    </div>
  );
}

export default DemoBadge;
