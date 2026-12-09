import { useTheme } from "@/core/theme";
import { Moon, Sun } from "@/shared/icons";

/**
 * Light/dark switch backed by the Knowing Eye theme engine
 * (`core/theme/theme-context.tsx`), which owns the `dark` class on `<html>`.
 * Do not toggle the class here directly - see Directive Area 02 ("Tone &
 * theme").
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { isDark, cycleThemeMode } = useTheme();

  return (
    <button
      type="button"
      onClick={cycleThemeMode}
      className={`rounded-xl border border-border bg-card/90 p-2 shadow-sm backdrop-blur-md transition-colors hover:bg-accent ${className}`}
      aria-label="Toggle theme"
    >
      {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}
