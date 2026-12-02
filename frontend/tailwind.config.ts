import type { Config } from "tailwindcss";

/**
 * Tremor ignores the shadcn `--chart-*` tokens and reads its own
 * `tremor` / `dark-tremor` colour scale. Both scales are derived here from the
 * live theme variables (src/styles/theme.css, injected per palette by
 * src/core/theme), so Tremor cards, tooltips, axes and legends follow the
 * active palette and light/dark mode with no per-component work. Because the
 * variables themselves switch on `.dark`, `tremor` and `dark-tremor` resolve
 * to the same expressions.
 *
 * Series colours: Tremor's `colors={[...]}` accepts any non-built-in name and
 * turns it into `fill-<name>` / `bg-<name>` / `stroke-<name>` / `text-<name>`
 * (see the safelist in src/styles/tremor.css), so `colors={["chart-1"]}` or
 * `["primary"]` paint with the live palette.
 */
const mixed = (colorVar: string, percent: number, withVar: string) =>
  `color-mix(in srgb, var(${colorVar}) ${percent}%, var(${withVar}))`;

const tremorColors = {
  brand: {
    faint: mixed("--primary", 8, "--card"),
    muted: mixed("--primary", 25, "--card"),
    subtle: mixed("--primary", 60, "--card"),
    DEFAULT: "var(--primary)",
    emphasis: mixed("--primary", 82, "--foreground"),
    inverted: "var(--primary-foreground)",
  },
  background: {
    muted: "var(--surface-tint)",
    subtle: "var(--muted)",
    DEFAULT: "var(--card)",
    emphasis: mixed("--foreground", 80, "--card"),
  },
  border: {
    DEFAULT: "var(--border)",
  },
  ring: {
    DEFAULT: "var(--border)",
  },
  content: {
    subtle: mixed("--muted-foreground", 70, "--card"),
    DEFAULT: "var(--muted-foreground)",
    emphasis: mixed("--foreground", 85, "--card"),
    strong: "var(--foreground)",
    inverted: "var(--card)",
  },
};

const shadow = "color-mix(in srgb, var(--foreground) 10%, transparent)";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    transparent: "transparent",
    current: "currentColor",
    extend: {
      colors: {
        tremor: tremorColors,
        "dark-tremor": tremorColors,
      },
      boxShadow: {
        "tremor-input": `0 1px 2px 0 ${shadow}`,
        "tremor-card": `0 1px 3px 0 ${shadow}, 0 1px 2px -1px ${shadow}`,
        "tremor-dropdown": `0 4px 6px -1px ${shadow}, 0 2px 4px -2px ${shadow}`,
        "dark-tremor-input": "0 1px 2px 0 rgb(0 0 0 / 0.2)",
        "dark-tremor-card": "0 1px 3px 0 rgb(0 0 0 / 0.3), 0 1px 2px -1px rgb(0 0 0 / 0.3)",
        "dark-tremor-dropdown":
          "0 4px 6px -1px rgb(0 0 0 / 0.35), 0 2px 4px -2px rgb(0 0 0 / 0.35)",
      },
      borderRadius: {
        "tremor-small": "calc(var(--radius) - 4px)",
        "tremor-default": "var(--radius)",
        "tremor-full": "9999px",
      },
      fontSize: {
        "tremor-label": ["0.75rem", { lineHeight: "1rem" }],
        "tremor-default": ["0.875rem", { lineHeight: "1.25rem" }],
        "tremor-title": ["1.125rem", { lineHeight: "1.75rem" }],
        "tremor-metric": ["1.875rem", { lineHeight: "2.25rem" }],
      },
    },
  },
};

export default config;
