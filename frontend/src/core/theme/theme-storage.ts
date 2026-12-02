import {
  type BackgroundStyleId,
  DEFAULT_BACKGROUND,
  isBackgroundStyleId,
} from "./background-presets";
import {
  type ColorThemeId,
  DEFAULT_COLOR_THEME,
  DEFAULT_THEME_MODE,
  type ThemeMode,
  isColorThemeId,
  isThemeMode,
} from "./theme-presets";

export interface ThemePreferences {
  mode: ThemeMode;
  palette: ColorThemeId;
  background: BackgroundStyleId;
}

/** Knowing Eye's own key; never collides with Theria or other apps on the origin. */
export const THEME_STORAGE_KEY = "knowing-eye-theme";

/** Key written by the old next-themes provider ("light" | "dark" | "system"). */
export const LEGACY_THEME_STORAGE_KEY = "theme";

export const DEFAULT_THEME_PREFERENCES: ThemePreferences = {
  mode: DEFAULT_THEME_MODE,
  palette: DEFAULT_COLOR_THEME,
  background: DEFAULT_BACKGROUND,
};

/**
 * Parses a stored value. Accepts the structured JSON shape and, for
 * migration, the bare strings next-themes used to write. Anything unknown
 * (including "system") falls back to defaults.
 */
export function parseStoredTheme(raw: string | null): ThemePreferences {
  if (!raw) return DEFAULT_THEME_PREFERENCES;

  if (raw === "light" || raw === "dark") {
    return { ...DEFAULT_THEME_PREFERENCES, mode: raw };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<ThemePreferences> | null;
    if (!parsed || typeof parsed !== "object") return DEFAULT_THEME_PREFERENCES;
    return {
      mode: isThemeMode(parsed.mode) ? parsed.mode : DEFAULT_THEME_MODE,
      palette: isColorThemeId(parsed.palette) ? parsed.palette : DEFAULT_COLOR_THEME,
      background: isBackgroundStyleId(parsed.background) ? parsed.background : DEFAULT_BACKGROUND,
    };
  } catch {
    return DEFAULT_THEME_PREFERENCES;
  }
}

/** Reads preferences, falling back to the legacy next-themes value once. */
export function readThemePreference(): ThemePreferences {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored !== null) return parseStoredTheme(stored);
    return parseStoredTheme(localStorage.getItem(LEGACY_THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_PREFERENCES;
  }
}

export function serializeThemePreference(preferences: ThemePreferences): string {
  return JSON.stringify(preferences);
}

/** Persists preferences and retires the legacy next-themes key. */
export function writeThemePreference(preferences: ThemePreferences): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, serializeThemePreference(preferences));
    localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
  } catch {
    /* storage unavailable: the theme still applies for this session */
  }
}
