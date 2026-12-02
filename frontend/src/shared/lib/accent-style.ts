import type { CSSProperties } from "react";

/** Module accent keys defined by the theme (`--accent-<key>` CSS variables). */
export type AccentKey =
  | "home"
  | "exams"
  | "monitoring"
  | "reports"
  | "users"
  | "settings"
  | "profile";

/**
 * Inline custom properties that scope the `.module-accent-*` utilities to one
 * module's accent colour. Spread into a `style` prop.
 */
export function accentStyle(key: AccentKey): CSSProperties {
  return {
    "--module-accent": `var(--accent-${key})`,
    "--module-accent-fg": `var(--accent-${key}-fg)`,
    "--module-accent-text": `var(--accent-${key}-text)`,
  } as CSSProperties;
}
