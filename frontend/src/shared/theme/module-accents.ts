import type { CSSProperties } from "react";

/**
 * Single source of truth for per-module accent colour (same shape as Theria
 * Finance's `moduleAccents.ts`). The actual colours live in CSS
 * (`styles/theme.css`: `--accent-<key>`, `-fg`, `-text`) so light/dark and the
 * active palette need no JS branching; this module only knows the keys and how
 * to point a component's `--module-accent*` variables at one of them. The
 * `.module-accent-*` utilities in theme.css render them.
 */
export const MODULE_ACCENT_KEYS = [
  "home",
  "exams",
  "monitoring",
  "reports",
  "users",
  "settings",
  "profile",
] as const;

export type ModuleAccentKey = (typeof MODULE_ACCENT_KEYS)[number];

export const isModuleAccentKey = (value: string): value is ModuleAccentKey =>
  (MODULE_ACCENT_KEYS as readonly string[]).includes(value);

/**
 * Inline style that points the `.module-accent-*` utilities at one module's
 * palette. Spread onto the element (or an ancestor) that carries the accent:
 *
 *   <div style={accentVars("exams")} className="module-accent-solid" />
 */
export const accentVars = (key: ModuleAccentKey): CSSProperties =>
  ({
    "--module-accent": `var(--accent-${key})`,
    "--module-accent-fg": `var(--accent-${key}-fg)`,
    "--module-accent-text": `var(--accent-${key}-text)`,
  }) as CSSProperties;

/** Raw `var(...)` references for consumers that need a colour string
 *  (chart fills/strokes, inline SVG). */
export const accentValue = (key: ModuleAccentKey): string => `var(--accent-${key})`;
export const accentFgValue = (key: ModuleAccentKey): string => `var(--accent-${key}-fg)`;
export const accentTextValue = (key: ModuleAccentKey): string => `var(--accent-${key}-text)`;
