import { ensureAlphaContrast, ensureContrast, mix, readableOn, rgba } from "./color-utils";

/**
 * Palette data for the Knowing Eye theme engine (ported from Theria Finance's
 * `themePresets.ts`). Every palette is built from a handful of seed colours;
 * everything else (muted text, accent tints, input borders, sidebar) is
 * derived and pushed through `ensureContrast` so every palette x mode lands on
 * WCAG AA by construction - `styles/theme-contrast.test.ts` enforces it.
 *
 * Deliberate departures from Theria:
 *  - `--border` is a soft but *visible* hairline (low-alpha foreground), and
 *    `--input` / `--form-field-border` stay >= 3:1 on the card. Theria's
 *    borderless look does not survive dense tables and forms.
 *  - `--accent` is a soft palette tint (hover/selected surfaces), not a vivid
 *    fill, because shadcn menus/tables use it for hover.
 *  - KE semantic tokens (status, care, gold, LCC anchors, form-field) exist in
 *    every palette and mode.
 */

export type ThemeMode = "dark" | "light";

export type ColorThemeId = "navy" | "emerald" | "pink" | "ocean" | "violet" | "amber" | "rose";

export type CssThemeTokens = Record<string, string>;

export interface ColorThemeDefinition {
  id: ColorThemeId;
  label: string;
  tagline: string;
  /** Light-mode primary, used for swatches. */
  swatch: string;
  modes: Record<ThemeMode, CssThemeTokens>;
}

export function getNextThemeMode(current: ThemeMode): ThemeMode {
  return current === "dark" ? "light" : "dark";
}

export const THEME_MODE_LABELS: Record<ThemeMode, string> = {
  dark: "Dark",
  light: "Light",
};

interface PaletteSpec {
  id: ColorThemeId;
  label: string;
  tagline: string;
  light: {
    primary: string;
    secondary: string;
    bg: string;
    fg: string;
    /** chart-3..5 */
    charts: [string, string, string];
  };
  dark: {
    primary: string;
    secondary: string;
    bg: string;
    card: string;
    muted: string;
    fg: string;
    charts: [string, string, string];
  };
}

const WHITE = "#ffffff";

/**
 * Institutional green chrome (sidebar, top bar pills, public header, bottom
 * nav). Identical in every palette - it is the brand colour - while the
 * palette still drives buttons, links and accents. `--sidebar*` is mapped
 * onto these so the shadcn sidebar turns green with no extra work.
 * `styles/theme-contrast.test.ts` asserts every text/indicator pair.
 */
const CHROME = {
  light: {
    chrome: "#1e5a3f",
    foreground: "#ffffff",
    muted: "#dcece3",
    hover: "rgba(255, 255, 255, 0.1)",
    active: "#2b7250",
    border: "rgba(255, 255, 255, 0.2)",
    indicator: "#e8c25f",
    onIndicator: "#0d2a1c",
  },
  dark: {
    chrome: "#0e3b28",
    foreground: "#ffffff",
    muted: "#c3dccf",
    hover: "rgba(255, 255, 255, 0.1)",
    active: "#1d5c3e",
    border: "rgba(255, 255, 255, 0.32)",
    indicator: "#e0b44c",
    onIndicator: "#0d2a1c",
  },
} as const;

function chromeTokens(mode: ThemeMode): CssThemeTokens {
  const c = CHROME[mode];
  return {
    "--chrome": c.chrome,
    "--chrome-foreground": c.foreground,
    "--chrome-muted": c.muted,
    "--chrome-hover": c.hover,
    "--chrome-active": c.active,
    "--chrome-border": c.border,
    "--chrome-indicator": c.indicator,

    "--sidebar": c.chrome,
    "--sidebar-foreground": c.foreground,
    "--sidebar-primary": c.indicator,
    "--sidebar-primary-foreground": c.onIndicator,
    "--sidebar-accent": c.active,
    "--sidebar-accent-foreground": c.foreground,
    "--sidebar-border": c.border,
    "--sidebar-ring": c.indicator,
  };
}

/** KnowingEye semantic colours: identical across palettes, split by mode. */
const SEMANTIC = {
  light: {
    safe: "#1e8658",
    watch: "#a16b16",
    alert: "#c23b32",
    destructive: "#c23b32",
    destructiveFg: "#ffffff",
    gold: "#a67c2e",
    care: "#c8503a",
    careSoft: "rgba(207, 101, 82, 0.14)",
  },
  dark: {
    safe: "#57c493",
    watch: "#e0b247",
    alert: "#e07a6b",
    destructive: "#e07a6b",
    destructiveFg: "#1a0805",
    gold: "#d4aa3d",
    care: "#e2917d",
    careSoft: "rgba(226, 145, 125, 0.14)",
  },
} as const;

function buildLight(spec: PaletteSpec): CssThemeTokens {
  const { primary, secondary, bg, fg, charts } = spec.light;
  const s = SEMANTIC.light;
  const card = WHITE;
  const muted = mix(bg, fg, 0.07);
  const mutedForeground = ensureContrast(mix(fg, WHITE, 0.45), fg, muted, 4.7);
  const accent = mix(card, primary, 0.12);
  const accentForeground = ensureContrast(primary, fg, accent, 5);
  const input = ensureContrast(mix(fg, card, 0.6), fg, card, 3.2);
  // Text-capable colours are pushed to AA on `muted`, the darkest light surface.
  const secondaryText = ensureContrast(secondary, "#000000", muted, 4.8);
  const safe = ensureContrast(s.safe, "#000000", muted, 4.8);
  const watch = ensureContrast(s.watch, "#000000", muted, 4.8);
  const alert = ensureContrast(s.alert, "#000000", muted, 4.8);
  const care = ensureContrast(s.care, "#000000", muted, 4.8);

  return {
    "color-scheme": "light",
    "--background": bg,
    "--foreground": fg,
    "--card": card,
    "--card-foreground": fg,
    "--popover": card,
    "--popover-foreground": fg,
    "--primary": primary,
    "--primary-foreground": readableOn(primary, WHITE, fg),
    "--secondary": secondaryText,
    "--secondary-foreground": readableOn(secondaryText, WHITE, fg),
    "--muted": muted,
    "--muted-foreground": mutedForeground,
    "--accent": accent,
    "--accent-foreground": accentForeground,
    "--destructive": alert,
    "--destructive-foreground": s.destructiveFg,
    "--border": `color-mix(in srgb, ${fg} 14%, transparent)`,
    "--input": input,
    "--input-background": rgba(fg, 0.05),
    "--form-field-bg": rgba(fg, 0.05),
    "--form-field-bg-hover": rgba(fg, 0.08),
    "--form-field-border": ensureAlphaContrast(fg, [card, bg], 0.5, 3.1),
    "--switch-background": mix(muted, fg, 0.22),
    "--ring": primary,

    "--status-safe": safe,
    "--status-watch": watch,
    "--status-alert": alert,
    "--income": "var(--status-safe)",
    "--expense": "var(--status-alert)",
    "--gold": s.gold,
    "--care": care,
    "--care-soft": s.careSoft,

    "--chart-1": primary,
    "--chart-2": secondaryText,
    "--chart-3": charts[0],
    "--chart-4": charts[1],
    "--chart-5": charts[2],

    ...chromeTokens("light"),

    "--lcc-green": "#1b4d36",
    "--lcc-green-vibrant": "#1f8a5b",
    "--lcc-green-light": "#3f8763",
    "--lcc-white": "#f7f5ea",
    "--lcc-blue": "#10203a",
    "--lcc-yellow": "#a67c2e",
  };
}

function buildDark(spec: PaletteSpec): CssThemeTokens {
  const { primary, secondary, bg, card, muted, fg, charts } = spec.dark;
  const s = SEMANTIC.dark;
  const popover = mix(card, fg, 0.05);
  const mutedForeground = ensureContrast(mix(fg, muted, 0.35), fg, muted, 4.7);
  const accent = mix(card, primary, 0.2);
  const accentForeground = ensureContrast(primary, fg, accent, 5);
  const input = ensureContrast(mix(fg, card, 0.5), fg, card, 3.2);
  // Text-capable colours are pushed to AA on `muted`, the lightest dark surface.
  const safe = ensureContrast(s.safe, "#ffffff", muted, 4.8);
  const watch = ensureContrast(s.watch, "#ffffff", muted, 4.8);
  const alert = ensureContrast(s.alert, "#ffffff", muted, 4.8);
  const care = ensureContrast(s.care, "#ffffff", muted, 4.8);
  const secondaryText = ensureContrast(secondary, "#ffffff", muted, 4.8);

  return {
    "color-scheme": "dark",
    "--background": bg,
    "--foreground": fg,
    "--card": card,
    "--card-foreground": fg,
    "--popover": popover,
    "--popover-foreground": fg,
    "--primary": primary,
    "--primary-foreground": readableOn(primary, WHITE, bg),
    "--secondary": secondaryText,
    "--secondary-foreground": readableOn(secondaryText, WHITE, bg),
    "--muted": muted,
    "--muted-foreground": mutedForeground,
    "--accent": accent,
    "--accent-foreground": accentForeground,
    "--destructive": alert,
    "--destructive-foreground": s.destructiveFg,
    "--border": `color-mix(in srgb, ${fg} 16%, transparent)`,
    "--input": input,
    "--input-background": "rgba(0, 0, 0, 0.42)",
    "--form-field-bg": "rgba(0, 0, 0, 0.42)",
    "--form-field-bg-hover": "rgba(0, 0, 0, 0.58)",
    "--form-field-border": ensureAlphaContrast("#ffffff", [card, bg], 0.35, 3.1),
    "--switch-background": mix(muted, fg, 0.22),
    "--ring": primary,

    "--status-safe": safe,
    "--status-watch": watch,
    "--status-alert": alert,
    "--income": "var(--status-safe)",
    "--expense": "var(--status-alert)",
    "--gold": s.gold,
    "--care": care,
    "--care-soft": s.careSoft,

    "--chart-1": primary,
    "--chart-2": secondaryText,
    "--chart-3": charts[0],
    "--chart-4": charts[1],
    "--chart-5": charts[2],

    ...chromeTokens("dark"),

    "--lcc-green": "#1b4d36",
    "--lcc-green-vibrant": "#1f8a5b",
    "--lcc-green-light": "#3f8763",
    "--lcc-white": "#f7f5ea",
    "--lcc-blue": "#10203a",
    "--lcc-yellow": "#a67c2e",
  };
}

const PALETTE_SPECS: PaletteSpec[] = [
  {
    id: "navy",
    label: "Navy",
    tagline: "Observation deck blue",
    light: {
      primary: "#2456a6",
      secondary: "#1c7b92",
      bg: "#eef2f9",
      fg: "#132743",
      charts: ["#1f8a5b", "#b5770f", "#5b57c9"],
    },
    dark: {
      primary: "#5b9af0",
      secondary: "#3fb0c9",
      bg: "#0a1322",
      card: "#0f1b30",
      muted: "#182740",
      fg: "#d7e2f2",
      charts: ["#57c493", "#e0b247", "#8f8ae6"],
    },
  },
  {
    id: "emerald",
    label: "Emerald",
    tagline: "Fresh campus green",
    light: {
      primary: "#047857",
      secondary: "#0f766e",
      bg: "#eef6f1",
      fg: "#052e16",
      charts: ["#2456a6", "#b5770f", "#6d4fd0"],
    },
    dark: {
      primary: "#34d399",
      secondary: "#2dd4bf",
      bg: "#0a0f0d",
      card: "#1a2420",
      muted: "#2d3832",
      fg: "#e8f5e9",
      charts: ["#5b9af0", "#e0b247", "#a78bfa"],
    },
  },
  {
    id: "pink",
    label: "Blush",
    tagline: "Soft pink accents",
    light: {
      primary: "#be185d",
      secondary: "#9d174d",
      bg: "#fbf1f6",
      fg: "#500724",
      charts: ["#0e7490", "#b5770f", "#6d4fd0"],
    },
    dark: {
      primary: "#f472b6",
      secondary: "#f9a8d4",
      bg: "#120a0f",
      card: "#1f1219",
      muted: "#352029",
      fg: "#fce7f3",
      charts: ["#2dd4bf", "#e0b247", "#a78bfa"],
    },
  },
  {
    id: "ocean",
    label: "Ocean",
    tagline: "Cool blue waters",
    light: {
      primary: "#0369a1",
      secondary: "#0e7490",
      bg: "#edf5fa",
      fg: "#0c4a6e",
      charts: ["#1f8a5b", "#b5770f", "#7c3aed"],
    },
    dark: {
      primary: "#38bdf8",
      secondary: "#22d3ee",
      bg: "#071018",
      card: "#101c28",
      muted: "#1e3040",
      fg: "#e0f2fe",
      charts: ["#57c493", "#e0b247", "#f472b6"],
    },
  },
  {
    id: "violet",
    label: "Violet",
    tagline: "Rich purple tones",
    light: {
      primary: "#6d28d9",
      secondary: "#4f46e5",
      bg: "#f4f0fb",
      fg: "#2e1065",
      charts: ["#1f8a5b", "#b5770f", "#0e7490"],
    },
    dark: {
      primary: "#a78bfa",
      secondary: "#818cf8",
      bg: "#0e0a14",
      card: "#1a1424",
      muted: "#2a2238",
      fg: "#ede9fe",
      charts: ["#57c493", "#e0b247", "#38bdf8"],
    },
  },
  {
    id: "amber",
    label: "Amber",
    tagline: "Warm golden glow",
    light: {
      primary: "#b45309",
      secondary: "#9a3412",
      bg: "#faf4ea",
      fg: "#451a03",
      charts: ["#2456a6", "#1f8a5b", "#7c3aed"],
    },
    dark: {
      primary: "#fbbf24",
      secondary: "#fb923c",
      bg: "#100c06",
      card: "#1c160c",
      muted: "#302818",
      fg: "#fef3c7",
      charts: ["#5b9af0", "#57c493", "#a78bfa"],
    },
  },
  {
    id: "rose",
    label: "Rose",
    tagline: "Bold coral red",
    light: {
      primary: "#be123c",
      secondary: "#9f1239",
      bg: "#fbf0f1",
      fg: "#4c0519",
      charts: ["#2456a6", "#b5770f", "#1f8a5b"],
    },
    dark: {
      primary: "#fb7185",
      secondary: "#fda4af",
      bg: "#11080a",
      card: "#1e1014",
      muted: "#341820",
      fg: "#ffe4e6",
      charts: ["#5b9af0", "#e0b247", "#57c493"],
    },
  },
];

export const COLOR_THEMES: ColorThemeDefinition[] = PALETTE_SPECS.map((spec) => ({
  id: spec.id,
  label: spec.label,
  tagline: spec.tagline,
  swatch: spec.light.primary,
  modes: { light: buildLight(spec), dark: buildDark(spec) },
}));

export const COLOR_THEME_MAP = Object.fromEntries(
  COLOR_THEMES.map((theme) => [theme.id, theme]),
) as Record<ColorThemeId, ColorThemeDefinition>;

export const COLOR_THEME_IDS: readonly ColorThemeId[] = COLOR_THEMES.map((t) => t.id);

export const DEFAULT_COLOR_THEME: ColorThemeId = "navy";
/** KnowingEye has always defaulted to light (Directive Area 02). */
export const DEFAULT_THEME_MODE: ThemeMode = "light";

export function getThemeTokens(palette: ColorThemeId, mode: ThemeMode): CssThemeTokens {
  return (COLOR_THEME_MAP[palette] ?? COLOR_THEME_MAP[DEFAULT_COLOR_THEME]).modes[mode];
}

export function isColorThemeId(value: unknown): value is ColorThemeId {
  return typeof value === "string" && (COLOR_THEME_IDS as readonly string[]).includes(value);
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark";
}
