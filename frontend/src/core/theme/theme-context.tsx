import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { applyThemeToDocument } from "./apply-theme";
import { BACKGROUND_STYLE_MAP, type BackgroundStyleId } from "./background-presets";
import {
  COLOR_THEME_MAP,
  type ColorThemeId,
  THEME_MODE_LABELS,
  type ThemeMode,
  getNextThemeMode,
} from "./theme-presets";
import {
  DEFAULT_THEME_PREFERENCES,
  THEME_STORAGE_KEY,
  type ThemePreferences,
  parseStoredTheme,
  readThemePreference,
  writeThemePreference,
} from "./theme-storage";

export interface ThemeContextType {
  themeMode: ThemeMode;
  colorTheme: ColorThemeId;
  backgroundStyle: BackgroundStyleId;
  isDark: boolean;
  preferences: ThemePreferences;
  cycleThemeMode: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  setColorTheme: (palette: ColorThemeId) => void;
  setBackgroundStyle: (background: BackgroundStyleId) => void;
  themeModeLabel: string;
  colorThemeLabel: string;
  backgroundLabel: string;
  appearanceHint: string;
}

function describe(preferences: ThemePreferences) {
  const modeLabel = THEME_MODE_LABELS[preferences.mode];
  const paletteLabel = COLOR_THEME_MAP[preferences.palette].label;
  return {
    themeModeLabel: modeLabel,
    colorThemeLabel: paletteLabel,
    backgroundLabel: BACKGROUND_STYLE_MAP[preferences.background].label,
    appearanceHint: `${modeLabel} · ${paletteLabel}`,
  };
}

const noop = () => {};

/** Used outside a provider (isolated component tests, stories). */
const FALLBACK_CONTEXT: ThemeContextType = {
  themeMode: DEFAULT_THEME_PREFERENCES.mode,
  colorTheme: DEFAULT_THEME_PREFERENCES.palette,
  backgroundStyle: DEFAULT_THEME_PREFERENCES.background,
  isDark: DEFAULT_THEME_PREFERENCES.mode === "dark",
  preferences: DEFAULT_THEME_PREFERENCES,
  cycleThemeMode: noop,
  setThemeMode: noop,
  setColorTheme: noop,
  setBackgroundStyle: noop,
  ...describe(DEFAULT_THEME_PREFERENCES),
};

const ThemeContext = createContext<ThemeContextType>(FALLBACK_CONTEXT);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<ThemePreferences>(() => readThemePreference());

  useEffect(() => {
    applyThemeToDocument(preferences);
    writeThemePreference(preferences);
  }, [preferences]);

  // Keep several open tabs in step.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY || event.newValue === null) return;
      setPreferences(parseStoredTheme(event.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setPreferences((prev) => ({ ...prev, mode }));
  }, []);

  const setColorTheme = useCallback((palette: ColorThemeId) => {
    setPreferences((prev) => ({ ...prev, palette }));
  }, []);

  const setBackgroundStyle = useCallback((background: BackgroundStyleId) => {
    setPreferences((prev) => ({ ...prev, background }));
  }, []);

  const cycleThemeMode = useCallback(() => {
    setPreferences((prev) => ({ ...prev, mode: getNextThemeMode(prev.mode) }));
  }, []);

  const value = useMemo<ThemeContextType>(
    () => ({
      themeMode: preferences.mode,
      colorTheme: preferences.palette,
      backgroundStyle: preferences.background,
      isDark: preferences.mode === "dark",
      preferences,
      cycleThemeMode,
      setThemeMode,
      setColorTheme,
      setBackgroundStyle,
      ...describe(preferences),
    }),
    [preferences, cycleThemeMode, setThemeMode, setColorTheme, setBackgroundStyle],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
