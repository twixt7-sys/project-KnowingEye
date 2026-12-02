import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "../ui/utils";
import { NAV_ACTIVE_SPRING } from "./nav-accent";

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
 * Public header link. Keeps the legacy `public-header-link*` class names and
 * re-asserts the glass look with important utilities (the legacy rules are
 * unlayered, so plain utilities would lose to them).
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
        "public-header-link relative inline-flex h-9 items-center rounded-full! bg-transparent! px-3.5! py-0! text-sm font-medium text-muted-foreground! transition-colors hover:bg-transparent! hover:text-foreground!",
        active && (portal ? "public-header-link--portal-active" : "public-header-link--active"),
        active && "text-primary-foreground! hover:text-primary-foreground!",
      )}
    >
      {active && (
        <motion.span
          layoutId={layoutId}
          aria-hidden
          transition={reduceMotion ? { duration: 0 } : NAV_ACTIVE_SPRING}
          className="absolute inset-0 rounded-full bg-primary shadow-sm"
        />
      )}
      <span className="relative z-10">{children}</span>
    </Link>
  );
}
