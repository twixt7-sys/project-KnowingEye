import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "../ui/utils";
import { CHROME_INDICATOR_BAR, NAV_ACTIVE_SPRING } from "./nav-accent";

type HeaderNavLinkProps = {
  to: string;
  active: boolean;
  /** Portal links (Examiner / Examinee) keep their own legacy active modifier. */
  portal?: boolean;
  reduceMotion: boolean;
  /** Shared layoutId so the active highlight glides between links. */
  layoutId: string;
  children: ReactNode;
};

/**
 * Public header link on the green chrome pill. Keeps the legacy
 * `public-header-link*` class names and re-asserts the chrome look with
 * important utilities so it holds even if a legacy rule sets the same
 * property. Active = lighter green pill + white text + a small yellow bar.
 */
export function HeaderNavLink({
  to,
  active,
  portal = false,
  reduceMotion,
  layoutId,
  children,
}: HeaderNavLinkProps) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "public-header-link relative inline-flex h-9 items-center rounded-full! bg-transparent! px-3.5! py-0! text-sm font-medium text-chrome-muted! outline-none transition-colors hover:bg-chrome-hover! hover:text-chrome-foreground! focus-visible:ring-2 focus-visible:ring-chrome-indicator",
        active && (portal ? "public-header-link--portal-active" : "public-header-link--active"),
        active && "text-chrome-foreground! hover:bg-transparent!",
      )}
    >
      {active && (
        <motion.span
          layoutId={layoutId}
          aria-hidden
          transition={reduceMotion ? { duration: 0 } : NAV_ACTIVE_SPRING}
          className="absolute inset-0 rounded-full bg-chrome-active"
        >
          <span className={CHROME_INDICATOR_BAR} />
        </motion.span>
      )}
      <span className="relative z-10">{children}</span>
    </Link>
  );
}
