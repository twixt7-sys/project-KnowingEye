import { cn } from "../ui/utils";

/**
 * Static, full-viewport page backdrop driven by theme variables
 * (`.app-page-background`). No animation; safe for workspace pages.
 */
export function AppBackground({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("app-page-background pointer-events-none fixed inset-0 z-0", className)}
    />
  );
}
