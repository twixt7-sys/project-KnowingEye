import type { CSSProperties } from "react";

/**
 * Local accent mapping for the app chrome (header, sidebar, bottom nav).
 *
 * Returns the same inline-style shape as `accentVars()` from
 * `@/shared/theme/module-accents`, so the `.module-accent-*` utilities pick
 * the palette up. It is kept local so the chrome does not depend on that
 * module; each variable falls back to the primary tokens when an
 * `--accent-<key>` palette is not defined.
 */
export type NavAccentKey =
  | "home"
  | "exams"
  | "monitoring"
  | "reports"
  | "users"
  | "settings"
  | "profile";

export function navAccentVars(key: NavAccentKey): CSSProperties {
  return {
    "--module-accent": `var(--accent-${key}, var(--primary))`,
    "--module-accent-fg": `var(--accent-${key}-fg, var(--primary-foreground))`,
    "--module-accent-text": `var(--accent-${key}-text, var(--primary))`,
  } as CSSProperties;
}

/** Workspace route -> accent module. Unknown paths fall back to `home`. */
export function navAccentKeyForPath(path: string): NavAccentKey {
  if (path === "/examiner" || path === "/examinee") return "home";
  if (path.startsWith("/examiner/archived") || path.startsWith("/exams")) return "exams";
  if (path.startsWith("/monitoring")) return "monitoring";
  if (path.startsWith("/reports")) return "reports";
  if (path.startsWith("/users")) return "users";
  if (path.startsWith("/settings")) return "settings";
  if (path.startsWith("/profile")) return "profile";
  return "home";
}

/**
 * Solid green chrome pill/panel (`--chrome*` tokens, identical in every
 * palette). Used by the public header, workspace top bar and bottom nav.
 * Text colour is set per element, never on the container, so popovers that
 * live inside a pill (alerts panel) keep their own foreground.
 */
export const CHROME_SURFACE = "border border-chrome-border bg-chrome shadow-lg";

/** Icon-only round button inside a chrome surface. */
export const CHROME_ICON_BUTTON =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-chrome-foreground outline-none transition-colors hover:bg-chrome-hover focus-visible:ring-2 focus-visible:ring-chrome-indicator";

/** Small indicator bar that rides on the sliding active pill. */
export const CHROME_INDICATOR_BAR =
  "pointer-events-none absolute bottom-1 left-1/2 h-0.5 w-4 -translate-x-1/2 rounded-full bg-chrome-indicator";

export const NAV_ACTIVE_SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;
export const NAV_LABEL_TRANSITION = { duration: 0.18, ease: "easeOut" } as const;
