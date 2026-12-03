import type { AppIcon } from "@/shared/icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Link } from "react-router";
import { cn } from "../ui/utils";
import {
  CHROME_INDICATOR_BAR,
  CHROME_SURFACE,
  NAV_ACTIVE_SPRING,
  NAV_LABEL_TRANSITION,
} from "./nav-accent";

export type BottomNavItem = {
  label: string;
  path: string;
  icon: AppIcon;
};

type BottomNavProps = {
  items: BottomNavItem[];
  isActive: (path: string) => boolean;
};

/**
 * Mobile bottom navigation: a floating solid green pill. Icon-only buttons; the
 * active one grows to show its label on a sliding lighter-green pill (shared via
 * `layoutId`). Hidden from `lg` up, where the sidebar takes over.
 */
export function BottomNav({ items, isActive }: BottomNavProps) {
  const reduceMotion = Boolean(useReducedMotion());

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 lg:hidden">
      <nav
        aria-label="Primary navigation"
        className="relative flex items-center justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div
          className={cn(
            "flex h-14 max-w-full items-center justify-between gap-1 rounded-full px-2",
            CHROME_SURFACE,
          )}
        >
          {items.map((item) => {
            const active = isActive(item.path);
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-label={item.label}
                title={item.label}
                aria-current={active ? "page" : undefined}
                className="relative flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-chrome-indicator"
              >
                {active && (
                  <motion.span
                    layoutId="bottom-nav-active-pill"
                    aria-hidden
                    transition={reduceMotion ? { duration: 0 } : NAV_ACTIVE_SPRING}
                    className="absolute inset-0 rounded-full bg-chrome-active"
                  >
                    <span className={CHROME_INDICATOR_BAR} />
                  </motion.span>
                )}
                <motion.span
                  whileTap={reduceMotion ? undefined : { scale: 0.94 }}
                  className={cn(
                    "relative z-10 flex min-w-0 items-center justify-center gap-1.5 px-2.5",
                    active ? "text-chrome-foreground" : "text-chrome-muted",
                  )}
                >
                  <Icon size={20} weight={active ? "bold" : "regular"} className="shrink-0" />
                  <AnimatePresence initial={false}>
                    {active && (
                      <motion.span
                        key="label"
                        initial={reduceMotion ? false : { opacity: 0, width: 0 }}
                        animate={{ opacity: 1, width: "auto" }}
                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, width: 0 }}
                        transition={reduceMotion ? { duration: 0 } : NAV_LABEL_TRANSITION}
                        className="max-w-[6rem] overflow-hidden truncate whitespace-nowrap text-xs font-semibold"
                      >
                        {item.label}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
