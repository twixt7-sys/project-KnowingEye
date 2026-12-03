import { Menu, PanelLeftClose, PanelLeftOpen } from "@/shared/icons";
import { motion, useReducedMotion } from "motion/react";
import { WorkspaceAlertsBell } from "../common/workspace-alerts-bell";
import { cn } from "../ui/utils";
import { FLOAT_SURFACE, TOP_SCRIM } from "./nav-accent";

type WorkspaceTopBarProps = {
  /** "Examiner" / "Examinee" - rendered as "<title> workspace". */
  title: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobileNav: () => void;
  user: { username?: string | null } | null;
  /** Examiner workspaces show the alerts bell. */
  showAlerts: boolean;
};

const ICON_BUTTON =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted";

/**
 * Floating top bar for workspace pages: two detached glass clusters (left
 * controls + live label, right alerts + user chip) over a soft scrim. Stays at
 * z-30 so dialogs, the drawer and the proctoring dock always sit above it.
 */
export function WorkspaceTopBar({
  title,
  collapsed,
  onToggleCollapse,
  onOpenMobileNav,
  user,
  showAlerts,
}: WorkspaceTopBarProps) {
  const reduceMotion = Boolean(useReducedMotion());
  const tap = reduceMotion ? undefined : { scale: 0.92 };

  return (
    <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top,0px)]">
      <div aria-hidden className={TOP_SCRIM} />

      <div className="relative flex items-center justify-between gap-2 px-3 py-2 sm:px-4 lg:px-6">
        <div
          className={cn(
            "flex h-10 min-w-0 items-center gap-1 rounded-full pl-1 pr-4",
            FLOAT_SURFACE,
          )}
        >
          <motion.button
            type="button"
            whileTap={tap}
            className={cn(ICON_BUTTON, "lg:hidden")}
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </motion.button>

          <motion.button
            type="button"
            whileTap={tap}
            className={cn(ICON_BUTTON, "hidden lg:inline-flex")}
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </motion.button>

          <div className="flex min-w-0 items-center gap-2.5 pl-1.5">
            <span className="live-dot" aria-hidden />
            <p className="truncate font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-muted-foreground">
              {title} workspace
            </p>
          </div>
        </div>

        {user && (
          <div className="flex shrink-0 items-center gap-1.5">
            {showAlerts && (
              <div
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-full",
                  FLOAT_SURFACE,
                  "[&>div]:h-full [&>div]:w-full [&_button[aria-expanded]]:h-full [&_button[aria-expanded]]:w-full [&_button[aria-expanded]]:rounded-full [&_button[aria-expanded]]:border-transparent [&_button[aria-expanded]]:bg-transparent",
                )}
              >
                <WorkspaceAlertsBell />
              </div>
            )}
            <div
              className={cn(
                "flex h-10 items-center gap-2 rounded-full pl-1 pr-1 sm:pr-4",
                FLOAT_SURFACE,
              )}
            >
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground"
                aria-hidden
              >
                {(user.username?.[0] ?? "?").toUpperCase()}
              </span>
              <span className="hidden text-sm font-medium sm:inline">{user.username}</span>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
