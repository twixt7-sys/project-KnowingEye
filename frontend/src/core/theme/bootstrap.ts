import { applyThemeToDocument } from "./apply-theme";
import { readThemePreference } from "./theme-storage";

/**
 * Side-effect module: imported first by App.tsx so the stored palette/mode is
 * on <html> before React renders anything (no flash of the default theme).
 */
if (typeof document !== "undefined") {
  applyThemeToDocument(readThemePreference());
}
