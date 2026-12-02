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

/** The shared floating surface (P1 `.float-surface`) plus its utility fallback. */
export const FLOAT_SURFACE = "float-surface bg-card/90 shadow-lg backdrop-blur-md";

/** Top scrim that fades page content into a floating row. */
export const TOP_SCRIM =
  "pointer-events-none absolute inset-x-0 top-0 -bottom-6 bg-gradient-to-b from-slate-300/55 via-slate-200/55 to-transparent dark:from-black/35 dark:via-black/35 dark:to-transparent";

/** Bottom scrim that fades page content into a floating row. */
export const BOTTOM_SCRIM =
  "pointer-events-none absolute -top-16 inset-x-0 bottom-0 bg-gradient-to-t from-slate-300/55 via-slate-200/55 to-transparent dark:from-black/35 dark:via-black/35 dark:to-transparent";

export const NAV_ACTIVE_SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;
export const NAV_LABEL_TRANSITION = { duration: 0.18, ease: "easeOut" } as const;
