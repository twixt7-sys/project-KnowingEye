import {
  BACKGROUND_STYLES,
  COLOR_THEMES,
  THEME_MODE_LABELS,
  type ThemeMode,
  getBackgroundPreviewStyle,
  useTheme,
} from "@/core/theme";
import { CheckIcon, Moon, Sun } from "@/shared/icons";
import type { ReactNode } from "react";
import { SectionPanel } from "./layout/section-panel";
import { Label } from "./ui/label";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { cn } from "./ui/utils";

const MODES: { id: ThemeMode; icon: typeof Sun }[] = [
  { id: "light", icon: Sun },
  { id: "dark", icon: Moon },
];

/** Shared card chrome: soft, rounded, with a primary ring on the checked option. */
const OPTION =
  "relative flex cursor-pointer flex-col rounded-xl border border-border bg-card/70 p-3 transition-colors hover:bg-card has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-card has-[[data-state=checked]]:ring-1 has-[[data-state=checked]]:ring-primary/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring";

function GroupHeading({ children }: { children: ReactNode }) {
  return (
    <p className="mb-2 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">
      {children}
    </p>
  );
}

function CheckBadge() {
  return (
    <span className="absolute right-2 top-2 hidden h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground group-has-[[data-state=checked]]:flex">
      <CheckIcon className="h-3 w-3" weight="bold" />
    </span>
  );
}

/**
 * Appearance settings: display mode, colour palette and page background.
 * Modelled on Theria Finance's ColorThemePicker / ThemeModeToggle; reads and
 * writes the app-wide theme engine (`core/theme`), which persists the choice.
 */
export function AppearancePicker({ className }: { className?: string }) {
  const {
    themeMode,
    colorTheme,
    backgroundStyle,
    isDark,
    setThemeMode,
    setColorTheme,
    setBackgroundStyle,
  } = useTheme();

  const activeTokens = COLOR_THEMES.find((t) => t.id === colorTheme)?.modes[themeMode];
  const activePrimary = activeTokens?.["--primary"] ?? "#2456a6";
  const activeBackground = activeTokens?.["--background"];

  return (
    <SectionPanel
      className={className}
      title="Appearance"
      description="Choose a display mode, colour palette and page background. Your choice is saved on this device."
    >
      <div className="space-y-6 p-5">
        <div>
          <GroupHeading>Display mode</GroupHeading>
          <RadioGroup
            aria-label="Display mode"
            value={themeMode}
            onValueChange={(value) => setThemeMode(value as ThemeMode)}
            className="grid-cols-2 gap-2 sm:max-w-sm"
          >
            {MODES.map(({ id, icon: Icon }) => (
              <Label key={id} htmlFor={`appearance-mode-${id}`} className={cn("group", OPTION)}>
                <RadioGroupItem id={`appearance-mode-${id}`} value={id} className="sr-only" />
                <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <Icon className="h-4 w-4" />
                  {THEME_MODE_LABELS[id]}
                </span>
                <CheckBadge />
              </Label>
            ))}
          </RadioGroup>
        </div>

        <div>
          <GroupHeading>Color theme</GroupHeading>
          <RadioGroup
            aria-label="Color theme"
            value={colorTheme}
            onValueChange={(value) => setColorTheme(value as typeof colorTheme)}
            className="grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"
          >
            {COLOR_THEMES.map((theme) => {
              const tokens = theme.modes[themeMode];
              return (
                <Label
                  key={theme.id}
                  htmlFor={`appearance-palette-${theme.id}`}
                  className={cn("group items-stretch gap-0", OPTION)}
                >
                  <RadioGroupItem
                    id={`appearance-palette-${theme.id}`}
                    value={theme.id}
                    className="sr-only"
                  />
                  <span
                    className="mb-2.5 flex h-10 items-end gap-1 overflow-hidden rounded-lg border border-border p-1.5"
                    style={{ backgroundColor: tokens["--background"] }}
                    aria-hidden
                  >
                    <span
                      className="h-full w-1/2 rounded-md"
                      style={{ backgroundColor: tokens["--primary"] }}
                    />
                    <span
                      className="h-2/3 w-1/4 rounded-md"
                      style={{ backgroundColor: tokens["--secondary"] }}
                    />
                    <span
                      className="h-1/3 w-1/4 rounded-md"
                      style={{ backgroundColor: tokens["--card"] }}
                    />
                  </span>
                  <span className="truncate text-sm font-semibold text-foreground">
                    {theme.label}
                  </span>
                  <span className="mt-0.5 text-[0.6875rem] leading-snug font-normal text-muted-foreground">
                    {theme.tagline}
                  </span>
                  <CheckBadge />
                </Label>
              );
            })}
          </RadioGroup>
        </div>

        <div>
          <GroupHeading>Background</GroupHeading>
          <p className="mb-2.5 text-xs text-muted-foreground">
            Patterns adapt to your color theme and display mode.
          </p>
          <RadioGroup
            aria-label="Background"
            value={backgroundStyle}
            onValueChange={(value) => setBackgroundStyle(value as typeof backgroundStyle)}
            className="grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"
          >
            {BACKGROUND_STYLES.map((style) => (
              <Label
                key={style.id}
                htmlFor={`appearance-background-${style.id}`}
                className={cn("group items-stretch gap-0 p-2", OPTION)}
              >
                <RadioGroupItem
                  id={`appearance-background-${style.id}`}
                  value={style.id}
                  className="sr-only"
                />
                <span
                  className="mb-2 block h-12 w-full rounded-lg border border-border"
                  style={getBackgroundPreviewStyle(
                    style.id,
                    activePrimary,
                    isDark,
                    activeBackground,
                  )}
                  aria-hidden
                />
                <span className="truncate text-xs font-semibold text-foreground">
                  {style.label}
                </span>
                <span className="truncate text-[0.6875rem] font-normal text-muted-foreground">
                  {style.tagline}
                </span>
                <CheckBadge />
              </Label>
            ))}
          </RadioGroup>
        </div>
      </div>
    </SectionPanel>
  );
}
