import { motion } from "motion/react";
import type { ReactNode } from "react";
import { type AccentKey, accentStyle } from "../../lib/accent-style";
import { pageEnter, useMotionSafe } from "../../lib/motion";
import { cn } from "../ui/utils";

type PageShellProps = {
  fill?: boolean;
  /** Scope everything inside to a module accent (`module-accent-*` utilities). */
  accent?: AccentKey;
  /** Opt in to the shared page entrance (fade + 10px rise); honors reduced motion. */
  enter?: boolean;
  className?: string;
  children: ReactNode;
};

/** Workspace page frame - use `fill` on overview-style pages that stretch tables. */
export function PageShell({
  fill = false,
  accent,
  enter = false,
  className,
  children,
}: PageShellProps) {
  const { safe } = useMotionSafe();
  const classes = cn(fill ? "page-shell" : "page-flow", className);
  const style = accent ? accentStyle(accent) : undefined;

  if (enter) {
    return (
      <motion.div {...safe(pageEnter)} style={style} className={classes}>
        {children}
      </motion.div>
    );
  }

  return (
    <div style={style} className={classes}>
      {children}
    </div>
  );
}
