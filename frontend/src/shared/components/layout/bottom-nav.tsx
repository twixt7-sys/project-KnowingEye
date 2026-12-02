import type { AppIcon } from "@/shared/icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Link } from "react-router";
import { cn } from "../ui/utils";
import {
  BOTTOM_SCRIM,
  FLOAT_SURFACE,
  NAV_ACTIVE_SPRING,
  NAV_LABEL_TRANSITION,
  navAccentKeyForPath,
  navAccentVars,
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
 * Mobile bottom navigation: a floating glass pill. Icon-only buttons; the
 * active one grows to show its label on a sliding accent pill (shared via
 * `layoutId`). Hidden from `lg` up, where the sidebar takes over.
 */
export function BottomNav({ items, isActive }: BottomNavProps) {
  const reduceMotion = Boolean(useReducedMotion());

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 lg:hidden">
      <div aria-hidden className={BOTTOM_SCRIM} />

      <nav
        aria-label="Primary navigation"
        className="relative flex items-center justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div
          className={cn(
            "flex h-14 max-w-full items-center justify-between gap-1 rounded-full border border-border px-2",
            FLOAT_SURFACE,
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
                style={navAccentVars(navAccentKeyForPath(item.path))}
                className="relative flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {active && (
                  <motion.span
                    layoutId="bottom-nav-active-pill"
                    aria-hidden
                    transition={reduceMotion ? { duration: 0 } : NAV_ACTIVE_SPRING}
                    className="module-accent-solid absolute inset-0 rounded-full shadow-sm"
                    style={{
                      backgroundColor: "var(--module-accent)",
                    }}
                  />
                )}
                <motion.span
                  whileTap={reduceMotion ? undefined : { scale: 0.94 }}
                  className="relative z-10 flex min-w-0 items-center justify-center gap-1.5 px-2.5 text-muted-foreground"
                  style={active ? { color: "var(--module-accent-fg)" } : undefined}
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
