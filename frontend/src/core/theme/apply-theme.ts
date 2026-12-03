import { BACKGROUND_CSS_KEYS, getBackgroundCssVars } from "./background-presets";
import { COLOR_THEMES, getThemeTokens } from "./theme-presets";
import type { ThemePreferences } from "./theme-storage";

const STYLE_ELEMENT_ID = "ke-theme-tokens";

function declarations(tokens: Record<string, string>): string {
  return Object.entries(tokens)
    .map(([key, value]) => `${key}:${value};`)
    .join("");
}

/**
 * Every palette x mode as a stylesheet:
 *   :root[data-color-theme="x"]        -> light tokens
 *   :root[data-color-theme="x"].dark   -> dark tokens
 *
 * Tokens live in a stylesheet (not inline on <html>) so that code which
 * temporarily removes the `.dark` class - the printable exam report does -
 * really does flip back to the light tokens of the same palette.
 */
export function buildThemeStyleSheet(): string {
  return COLOR_THEMES.map(
    (theme) =>
      `:root[data-color-theme="${theme.id}"]{${declarations(theme.modes.light)}}` +
      `:root[data-color-theme="${theme.id}"].dark{${declarations(theme.modes.dark)}}`,
  ).join("\n");
}

function ensureStyleSheet(): void {
  if (document.getElementById(STYLE_ELEMENT_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ELEMENT_ID;
  style.textContent = buildThemeStyleSheet();
  document.head.appendChild(style);
}

/**
 * Applies preferences to <html>: the `.dark` class (so Tailwind's
 * `@custom-variant dark` keeps working), `data-color-theme`, `data-background`,
 * the `--app-background-*` variables and the browser `theme-color` meta.
 */
export function applyThemeToDocument(preferences: ThemePreferences): void {
  ensureStyleSheet();

  const root = document.documentElement;
  const isDark = preferences.mode === "dark";
  root.classList.remove("light", "dark");
  root.classList.add(preferences.mode);
  root.dataset.colorTheme = preferences.palette;
  root.dataset.background = preferences.background;

  const tokens = getThemeTokens(preferences.palette, preferences.mode);
  const backgroundVars = getBackgroundCssVars(preferences.background, tokens["--primary"], isDark);
  for (const key of BACKGROUND_CSS_KEYS) root.style.removeProperty(key);
  for (const [key, value] of Object.entries(backgroundVars)) {
    root.style.setProperty(key, value);
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", tokens["--background"]);
}
